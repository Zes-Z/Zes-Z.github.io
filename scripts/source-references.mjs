import ts from 'typescript';

/** Read module references from syntax, including type-only imports and re-exports. */
export function moduleReferences(source, extension = '.ts') {
  const sections = [];
  if (extension === '.astro') {
    const front = source.match(/^[\s\uFEFF]*?---\r?\n([\s\S]*?)\r?\n---/);
    if (front) sections.push(front[1]);
    for (const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) sections.push(match[1]);
  } else if (extension === '.css') {
    return [...source.matchAll(/@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g)].map(match => ({ specifier: match[1], typeOnly: false }));
  } else sections.push(source);
  const references = [];
  for (const text of sections) {
    const file = ts.createSourceFile('source' + extension, text, ts.ScriptTarget.Latest, true, extension === '.tsx' || extension === '.jsx' ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const add = (node, typeOnly = false) => {
      if (node && ts.isStringLiteralLike(node)) references.push({ specifier: node.text, typeOnly });
    };
    const visit = node => {
      if (ts.isImportDeclaration(node)) {
        const clause = node.importClause;
        const named = clause?.namedBindings;
        add(node.moduleSpecifier, Boolean(clause?.isTypeOnly || clause && !clause.name && named && ts.isNamedImports(named) && named.elements.length && named.elements.every(item => item.isTypeOnly)));
      } else if (ts.isExportDeclaration(node)) {
        const clause = node.exportClause;
        add(node.moduleSpecifier, Boolean(node.isTypeOnly || clause && ts.isNamedExports(clause) && clause.elements.length && clause.elements.every(item => item.isTypeOnly)));
      } else if (ts.isImportTypeNode(node)) {
        if (ts.isLiteralTypeNode(node.argument)) add(node.argument.literal, true);
      } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || node.expression.getText(file) === 'require' || node.expression.getText(file) === 'import.meta.resolve')) {
        add(node.arguments[0]);
      }
      ts.forEachChild(node, visit);
    };
    visit(file);
  }
  return references;
}
