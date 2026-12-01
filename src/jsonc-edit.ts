import { applyEdits, createScanner, Edit, getNodeValue, Node, parseTree, SyntaxKind } from 'jsonc-parser';
import { isObject, own, parseObject } from './config';
import { equivalent } from './settings-apply';

/** Record only syntax tokens. Whitespace and comments are kept unless a code line becomes empty. */
function syntaxRemovals(text: string, offset: number, edits: Edit[] = []): Edit[] {
    const scanner = createScanner(text, false);
    for (let token = scanner.scan(); token !== SyntaxKind.EOF; token = scanner.scan()) {
        if (![SyntaxKind.LineCommentTrivia, SyntaxKind.BlockCommentTrivia, SyntaxKind.Trivia, SyntaxKind.LineBreakTrivia].includes(token)) {
            edits.push({ offset: offset + scanner.getTokenOffset(), length: scanner.getTokenLength(), content: '' });
        }
    }
    return edits;
}

function vacatedLineEdits(text: string, removals: Edit[], keepFirstBreak = false): Edit[] {
    if (!removals.length) { return removals; }
    removals.sort((left, right) => left.offset - right.offset);
    const edits: Edit[] = [];
    let next = 0;
    for (const match of text.matchAll(/[^\r\n]*(?:\r\n|\r|\n|$)/g)) {
        if (next === removals.length) { break; }
        const offset = match.index!;
        const line = match[0];
        const lineEdits: Edit[] = [];
        while (next < removals.length && removals[next].offset < offset + line.length) {
            lineEdits.push(removals[next++]);
        }
        if (!lineEdits.length) { continue; }
        const remaining = applyEdits(line, lineEdits.map(edit => ({ ...edit, offset: edit.offset - offset })));
        if (/^[\t ]*(?:\r\n|\r|\n)?$/.test(remaining)) {
            // Keep the first break of a replaced value if its retained comment was on a later line.
            const length = keepFirstBreak && offset === 0 ? line.replace(/[\r\n]+$/, '').length : line.length;
            edits.push({ offset, length, content: '' });
        } else {
            for (const edit of lineEdits) { edits.push(edit); }
        }
    }
    return edits;
}

function lineIndent(text: string, offset: number): string {
    const start = Math.max(text.lastIndexOf('\n', offset - 1), text.lastIndexOf('\r', offset - 1)) + 1;
    return /^[\t ]*/.exec(text.slice(start, offset))![0];
}

type Formatting = { unit: string; eol: string };

/** Append at the closing bracket and add only a missing separator to the preceding entry. */
function appendEntries(text: string, additions: ReadonlyArray<readonly [string | undefined, unknown]>,
    indent: string, { unit, eol }: Formatting): string {
    const children = parseTree(text)!.children ?? [];
    const last = children[children.length - 1];
    const close = text.length - 1;
    const lastEnd = last ? last.offset + last.length : 1;
    const scanner = createScanner(text.slice(lastEnd, close), true);
    const trailingComma = scanner.scan() === SyntaxKind.CommaToken;
    const closeLine = Math.max(text.lastIndexOf("\n", close - 1), text.lastIndexOf("\r", close - 1)) + 1;
    const separateClose = /^[\t ]*$/.test(text.slice(closeLine, close));
    const entryIndent = children.map(child => lineIndent(text, child.offset))
        .find(candidate => candidate.startsWith(indent) && candidate.length > indent.length) ?? indent + unit;
    const entries = additions.map(([key, value]) => {
        const prefix = key === undefined ? '' : JSON.stringify(key) + ': ';
        return entryIndent + prefix + JSON.stringify(value, null, unit).split('\n').join(eol + entryIndent);
    }).join(',' + eol) + (trailingComma ? ',' : '');
    const offset = separateClose ? closeLine : close;
    const suffix = separateClose ? '' : indent;
    const content = (separateClose ? '' : eol) + entries + eol + suffix;
    const edits: Edit[] = [{ offset, length: 0, content }];
    if (last && !trailingComma) {
        if (lastEnd === offset) { edits[0].content = ',' + content; }
        else { edits.push({ offset: lastEnd, length: 0, content: ',' }); }
    }
    return applyEdits(text, edits);
}

function rewrite(text: string, node: Node, value: unknown, formattingOptions: Formatting): string {
    const original = text.slice(node.offset, node.offset + node.length);
    if (equivalent(getNodeValue(node), value)) { return original; }
    if ((node.type === 'object' && isObject(value)) || (node.type === 'array' && Array.isArray(value))) {
        const children = node.children ?? [];
        const object = node.type === 'object';
        const keys = children.map((child, index) => object ? child.children![0].value as string : index);
        const edits: Edit[] = [];
        const removals: Edit[] = [];
        const seen = new Set(keys);
        for (let index = 0; index < children.length; index++) {
            const child = children[index];
            const key = keys[index];
            const present = object ? own(value as object, key as string) : index < (value as unknown[]).length;
            if (!present) {
                const old = text.slice(child.offset, child.offset + child.length);
                syntaxRemovals(old, child.offset - node.offset, removals);
                // A separator belongs to the preceding element. A surviving final comma is valid JSONC.
                const end = children[index + 1]?.offset ?? node.offset + node.length - 1;
                const scanner = createScanner(text.slice(child.offset + child.length, end), false);
                for (let token = scanner.scan(); token !== SyntaxKind.EOF; token = scanner.scan()) {
                    if (token === SyntaxKind.CommaToken) {
                        removals.push({ offset: child.offset + child.length - node.offset + scanner.getTokenOffset(), length: 1, content: '' });
                    }
                }
            } else if (keys.lastIndexOf(key) === index) {
                // JSONC follows JSON's last duplicate key wins rule. Do not edit an ineffective earlier occurrence.
                const childValue = object ? child.children![1] : child;
                const next = (value as Record<string | number, unknown>)[key];
                const content = rewrite(text, childValue, next, formattingOptions);
                if (content !== text.slice(childValue.offset, childValue.offset + childValue.length)) {
                    edits.push({ offset: childValue.offset - node.offset, length: childValue.length, content });
                }
            }
        }
        const updated = applyEdits(original, [...edits, ...vacatedLineEdits(original, removals)]);
        const additions = object
            ? Object.entries(value as object).filter(([key]) => !seen.has(key))
                .map(([key, item]) => [key, item] as const)
            : (value as unknown[]).slice(children.length).map(item => [undefined, item] as const);
        return additions.length ? appendEntries(updated, additions, lineIndent(text, node.offset), formattingOptions) : updated;
    }
    // A type change can discard a whole subtree. Retain its comments next to the new value.
    const retained = applyEdits(original, vacatedLineEdits(original, syntaxRemovals(original, 0), true));
    if (!retained.trim()) { return JSON.stringify(value); }
    const separator = /[\r\n]$/.test(retained) ? '' : formattingOptions.eol;
    return retained + separator + lineIndent(text, node.offset) + JSON.stringify(value);
}

/** Text is patched recursively; resulting ordinary object/array values still replace, never merge. */
export function editSettingValue(text: string, key: string, value: unknown, workspaceFile: boolean, fallbackEol = '\n'): string {
    const rootValue = parseObject(text, 'output settings');
    const bom = text.startsWith('\uFEFF') ? '\uFEFF' : '';
    const body = text.slice(bom.length);
    const root = parseTree(body)!;
    const values = workspaceFile ? rootValue.settings : rootValue;
    if (workspaceFile && values !== undefined && !isObject(values)) { throw new Error('workspace settings must be an object'); }
    const nextSettings = Object.assign(Object.create(null), values ?? {});
    if (value === undefined) { delete nextSettings[key]; } else { nextSettings[key] = value; }
    const nextRoot = workspaceFile ? Object.assign(Object.create(null), rootValue, { settings: nextSettings }) : nextSettings;
    const rootIndent = lineIndent(body, root.offset);
    const propertyIndent = root.children?.map(child => lineIndent(body, child.offset))
        .find(indent => indent.startsWith(rootIndent) && indent.length > rootIndent.length);
    const unit = propertyIndent?.slice(rootIndent.length) ?? '  ';
    const formattingOptions = { unit, eol: /\r\n|\n|\r/.exec(body)?.[0] ?? fallbackEol };
    const updated = bom + body.slice(0, root.offset) + rewrite(body, root, nextRoot, formattingOptions) + body.slice(root.offset + root.length);
    if (!equivalent(parseObject(updated, 'edited output'), nextRoot)) { throw new Error('JSONC edit did not produce the planned settings'); }
    return updated;
}
