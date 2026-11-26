# Issues

- [ ] Zod 4 is not supported. Introspection uses Zod 3's `_def.typeName` and `checks` layout.
- [ ] Refinements (`.refine`, `.superRefine`), transforms, and cross-field checks are not represented in the form. A value can pass the browser's checks and still fail the schema.
- [ ] The inline script maps browser validity to messages. `tooShort` is not implemented by jsdom, so the unit test stubs `validity`; the real behaviour was checked once in Chromium (see `validation.md`), and that check is not part of the test suite.
- [ ] `npm audit` reports GHSA-mrhx-c7xc-m3w5 against every Zod 3 release. It concerns validation, which this tool does not do, and the fix exists only in Zod 4 (unsupported here).
- [ ] An unticked checkbox is not submitted by browsers, so the server must treat a missing field as `false`.
- [ ] Arrays and unions are reported as unsupported, not rendered.
- [ ] A `.default(...)` value is not written to the input as its default.
- [ ] The React output does not render the custom messages; the browser's own messages show instead.
- [ ] The schema loader accepts ES modules only. A TypeScript schema must be compiled first.
- [ ] Label text is derived from the field name. A schema has no label field, so a `describe()` text becomes the hint, not the label.
