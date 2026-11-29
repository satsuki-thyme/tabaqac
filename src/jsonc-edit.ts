import { applyEdits, createScanner, Edit, getNodeValue, modify, Node, parseTree, SyntaxKind } from 'jsonc-parser';
import { isObject, own, parseObject } from './config';
import { equivalent } from './settings-apply';

/** Keep comments/trivia when a value or property is removed, without treating strings as comments. */
function trivia(text: string): string {
    const scanner = createScanner(text, false);
    const edits: Edit[] = [];
    for (let token = scanner.scan(); token !== SyntaxKind.EOF; token = scanner.scan()) {
        if (![SyntaxKind.LineCommentTrivia, SyntaxKind.BlockCommentTrivia, SyntaxKind.Trivia, SyntaxKind.LineBreakTrivia].includes(token)) {
            edits.push({ offset: scanner.getTokenOffset(), length: scanner.getTokenLength(), content: '' });
        }
    }
    return applyEdits(text, edits);
}

function rewrite(text: string, node: Node, value: unknown, eol: string): string {
    const original = text.slice(node.offset, node.offset + node.length);
    if (equivalent(getNodeValue(node), value)) { return original; }
    if ((node.type === 'object' && isObject(value)) || (node.type === 'array' && Array.isArray(value))) {
        const children = node.children ?? [];
        const object = node.type === 'object';
        const keys = children.map((child, index) => object ? child.children![0].value as string : index);
        const edits: Edit[] = [];
        const seen = new Set(keys);
        for (let index = 0; index < children.length; index++) {
            const child = children[index];
            const key = keys[index];
            const present = object ? own(value as object, key as string) : index < (value as unknown[]).length;
            if (!present) {
                const old = text.slice(child.offset, child.offset + child.length);
                edits.push({ offset: child.offset - node.offset, length: child.length, content: trivia(old) });
                // A separator belongs to the preceding element. A surviving final comma is valid JSONC.
                const end = children[index + 1]?.offset ?? node.offset + node.length - 1;
                const scanner = createScanner(text.slice(child.offset + child.length, end), false);
                for (let token = scanner.scan(); token !== SyntaxKind.EOF; token = scanner.scan()) {
                    if (token === SyntaxKind.CommaToken) {
                        edits.push({ offset: child.offset + child.length - node.offset + scanner.getTokenOffset(), length: 1, content: '' });
                    }
                }
            } else if (keys.lastIndexOf(key) === index) {
                // JSONC follows JSON's last duplicate key wins rule. Do not edit an ineffective earlier occurrence.
                const childValue = object ? child.children![1] : child;
                const next = (value as Record<string | number, unknown>)[key];
                const content = rewrite(text, childValue, next, eol);
                if (content !== text.slice(childValue.offset, childValue.offset + childValue.length)) {
                    edits.push({ offset: childValue.offset - node.offset, length: childValue.length, content });
                }
            }
        }
        let updated = applyEdits(original, edits);
        const options = { formattingOptions: { insertSpaces: true, tabSize: 2, eol } };
        if (object) {
            for (const key of Object.keys(value as object)) {
                if (!seen.has(key)) { updated = applyEdits(updated, modify(updated, [key], (value as Record<string, unknown>)[key], options)); }
            }
        } else {
            for (let index = children.length; index < (value as unknown[]).length; index++) {
                updated = applyEdits(updated, modify(updated, [-1], (value as unknown[])[index], options));
            }
        }
        return updated;
    }
    // A type change can discard a whole subtree. Retain its comments next to the new value.
    const retained = trivia(original);
    return `${retained.trim() ? retained + eol : ''}${JSON.stringify(value)}`;
}

/** Text is patched recursively; resulting ordinary object/array values still replace, never merge. */
export function editSettingValue(text: string, key: string, value: unknown, workspaceFile: boolean): string {
    const rootValue = parseObject(text, 'output settings');
    const bom = text.startsWith('\uFEFF') ? '\uFEFF' : '';
    const body = text.slice(bom.length);
    const root = parseTree(body)!;
    const values = workspaceFile ? rootValue.settings : rootValue;
    if (workspaceFile && values !== undefined && !isObject(values)) { throw new Error('workspace settings must be an object'); }
    const nextSettings = Object.assign(Object.create(null), values ?? {});
    if (value === undefined) { delete nextSettings[key]; } else { nextSettings[key] = value; }
    const nextRoot = workspaceFile ? Object.assign(Object.create(null), rootValue, { settings: nextSettings }) : nextSettings;
    const updated = bom + body.slice(0, root.offset) + rewrite(body, root, nextRoot, text.includes('\r\n') ? '\r\n' : '\n') + body.slice(root.offset + root.length);
    if (!equivalent(parseObject(updated, 'edited output'), nextRoot)) { throw new Error('JSONC edit did not produce the planned settings'); }
    return updated;
}
