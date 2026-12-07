import { readFileSync, writeFileSync } from 'node:fs'

export const PUBLIC_FIELDS = [
  'id', 'city', 'country', 'continent', 'lat', 'lng',
  'organisationName', 'organisationType', 'yearFounded',
  'contactPerson', 'positionTitle', 'active2026',
]

export function writePublicOffices(root, outFile) {
  const offices = JSON.parse(readFileSync(root + 'public/offices.json', 'utf8'))
  const pub = offices.map(o => Object.fromEntries(PUBLIC_FIELDS.filter(k => k in o).map(k => [k, o[k]])))
  writeFileSync(outFile, JSON.stringify(pub))
  return pub.length
}
