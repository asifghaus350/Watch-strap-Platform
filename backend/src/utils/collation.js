/**
 * Compare text ignoring upper and lower case ("Leather" equals "leather").
 * Used by the unique name indexes and by the checks that run before them,
 * so both agree on what counts as the same name.
 */
const CASE_INSENSITIVE = Object.freeze({ locale: "en", strength: 2 });

module.exports = { CASE_INSENSITIVE };
