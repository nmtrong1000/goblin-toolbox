/*
 * oxlint plugin for the comment rule in docs/conventions/CODE_CONVENTIONS.md, loaded by `jsPlugins` in
 * .oxlintrc.json. No built-in rule covers it: `no-inline-comments` allows a comment on its own line.
 */
const message =
  'Comments go only in the header block at the top of the file. Move this one there if it says why or warns about something; delete it if it describes the code.';

const headerOnly = {
  create: (context) => ({
    Program(program) {
      const codeStart = program.body[0]?.range[0] ?? Infinity;
      for (const comment of context.sourceCode.getAllComments()) {
        if (comment.range[0] > codeStart) context.report({ loc: comment.loc, message });
      }
    },
  }),
};

export default { meta: { name: 'comments' }, rules: { 'header-only': headerOnly } };
