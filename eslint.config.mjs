import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'dist-server/**/*', 'node_modules/**/*', 'server/**/*', 'tests/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
