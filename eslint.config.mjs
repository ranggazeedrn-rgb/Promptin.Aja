import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'dist-server/**/*', 'node_modules/**/*', 'assets/**/*', 'server/**/*', 'tests/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
