/**
 * Who may send updates to this בית: the public half of each key an update
 * can be signed with, in base64. The secret half is never in the code and
 * never on the server the updates come from, so that server alone can't make
 * an update a phone accepts.
 *
 * Empty = no updates this way. A copy of the project puts its own key here.
 * Loading code from a file or from GitHub never asks for a key.
 */
export const UPDATE_KEYS = ["6st0DYRBdO4g7ng9VwodHHxXCyEC+WwoFyNE3q4bMXk="];

/** Where a new build is downloaded, for a change that code alone can't bring. */
export const BUILDS_PAGE = "https://github.com/rdiol12/bayit/releases";
