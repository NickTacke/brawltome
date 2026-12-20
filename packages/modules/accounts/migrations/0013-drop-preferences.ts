// nothing has read or written these rows since the old web app was retired, the site keeps themes in the browser.
// dropping the foreign key briefly locks accounts.users too, hence the short lock timeout
const sql = `SET LOCAL lock_timeout = '5s';

DROP TABLE accounts.preferences;`

export const dropAccountPreferences = {
  identity: 'accounts/0013',
  predecessor: 'accounts/0012',
  checksum: '6e494c9cbb92c4b1397487f16e28fe09b6d178d0951328bc121ce59a64df3f3e',
  sql,
} as const
