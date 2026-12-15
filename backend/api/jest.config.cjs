module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/test/*.spec.ts'],
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: 'tsconfig.test.json' }] },
};
