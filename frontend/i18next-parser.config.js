module.exports = {
    contextSeparator: '_',
    createOldCatalogs: false,
    defaultNamespace: 'translation',
    defaultValue: '',
    indentation: 2,
    input: ['app/**/!(*.d).{ts,tsx}', 'layout/**/!(*.d).{ts,tsx}'],
    output: 'public/locales/$LOCALE/$NAMESPACE.json',
    locales: ['en', 'vi'],
    keySeparator: false,
    namespaceSeparator: false,
    sort: true,
    useKeysAsDefaultValue: false,
    keepRemoved: true,
    clean: false,
    lexers: {
        tsx: ['JsxLexer'],
        ts: ['JavascriptLexer'],
        js: ['JavascriptLexer'],
        jsx: ['JsxLexer']
    },
    verbose: true,
    updateFiles: true
};
