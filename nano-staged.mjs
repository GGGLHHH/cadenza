// A function, so that nano-staged does not append the file names: the script asks git for them.
export default {
  '*': () => 'node scripts/fix-staged.mjs',
}
