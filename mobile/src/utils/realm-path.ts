// A realm path: a domain, then /r/ and lowercase path elements. See the package path rule
// (rePkgPathURL) in gno's tm2/pkg/std/memfile.go.
const REALM_PATH = /^([a-z0-9-]+\.)*[a-z0-9-]+\.[a-z]{2,}\/r(\/[a-z0-9\-_]+)+$/;

export const isValidRealm = (realm: string): boolean => REALM_PATH.test(realm);
