import * as i18n from '@solid-primitives/i18n';

const literal = (value: unknown) =>
  typeof value === 'string' ? value.replaceAll('$', '$$$$') : value;

const literalValues = (args: unknown) =>
  args &&
  Object.fromEntries(
    Object.entries(args).map(([key, value]) => [key, literal(value)]),
  );

/**
 * The library's resolver hands a value to `String.replace` as a pattern, where `$` has a meaning
 * of its own. The values are often text others wrote (names, paths), shown as they are.
 */
export const resolveTemplate: i18n.TemplateResolver = <T extends string>(
  template: T,
  ...args: i18n.ResolveArgs<T, string>
) =>
  i18n.resolveTemplate(
    template,
    ...(args.map(literalValues) as i18n.ResolveArgs<T, string>),
  );
