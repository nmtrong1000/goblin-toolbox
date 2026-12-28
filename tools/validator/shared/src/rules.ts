export const englishRules = {
  parse: 'Cannot be read. See line {{expected}}.',
  type: 'Must be of type {{expected}}.',
  enum: 'Must be one of: {{expected}}.',
  const: 'Must be {{expected}}.',
  not: 'Must not match {{expected}}.',
  anyOf: 'Must match at least one option. {{expected}}',
  oneOf: 'Must match exactly one option. {{expected}}',
  required: 'Must have the property "{{expected}}".',
  dependentRequired: 'Must also have the property "{{expected}}".',
  dependencies: 'Must also have the property "{{expected}}".',
  minProperties: 'The number of properties must be at least {{expected}}.',
  maxProperties: 'The number of properties must be at most {{expected}}.',
  propertyNames: 'The property name is wrong. {{expected}}',
  properties: 'This property is not allowed.',
  patternProperties: 'This property is not allowed.',
  additionalProperties: 'This property is not allowed.',
  unevaluatedProperties: 'This property is not allowed.',
  minItems: 'The number of items must be at least {{expected}}.',
  maxItems: 'The number of items must be at most {{expected}}.',
  prefixItems: 'This item is not allowed.',
  items: 'This item is not allowed.',
  additionalItems: 'This item is not allowed.',
  unevaluatedItems: 'This item is not allowed.',
  contains: 'Must have an item that matches {{expected}}.',
  minContains: 'The number of matching items must be at least {{expected}}.',
  maxContains: 'The number of matching items must be at most {{expected}}.',
  uniqueItems: 'All items must be different.',
  minimum: 'Must be at least {{expected}}.',
  maximum: 'Must be at most {{expected}}.',
  exclusiveMinimum: 'Must be more than {{expected}}.',
  exclusiveMaximum: 'Must be less than {{expected}}.',
  multipleOf: 'Must be a multiple of {{expected}}.',
  minLength: 'The number of characters must be at least {{expected}}.',
  maxLength: 'The number of characters must be at most {{expected}}.',
  pattern: 'Must match the pattern {{expected}}.',
  format: 'Must have the format {{expected}}.',
  false: 'This value is not allowed.',
  $ref: 'Must point to a part that exists.',
};

export type Rule = keyof typeof englishRules;
export type RuleTemplates = Record<Rule, string>;

export function isRule(keyword: string): keyword is Rule {
  return Object.hasOwn(englishRules, keyword);
}

export function ruleMessage(templates: RuleTemplates, rule: Rule, expected = ''): string {
  return templates[rule].replace('{{expected}}', () => expected).trim();
}
