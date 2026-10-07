/**
 * Verify every YouTube URL really exists, and record the title YouTube reports.
 *
 * A URL is only accepted if YouTube's own oEmbed endpoint returns 200 for it.
 * That endpoint answers 404 for a video that does not exist or is not public, so
 * it is a genuine existence check rather than a guess. Nothing is invented: if a
 * candidate fails, the field is left empty and reported.
 */

const CANDIDATES = [
  // exp, part, topic actually in the notebook, videoId, why this matches
  ['exp1', 1, 'pd.read_csv â€” load a CSV into a DataFrame', 'ZyhVh-qRZPA', 'pandas Pt 1: Installation and Loading Data'],
  ['exp1', 2, 'df.to_csv â€” write a DataFrame to a CSV file', 'N6hyN6BW6ao', 'pandas Pt 11: Reading/Writing Data to Different Sources (CSV)'],
  ['exp1', 3, 'df.to_json / pd.read_json â€” JSON with pandas', 'N6hyN6BW6ao', 'pandas Pt 11: Reading/Writing Data to Different Sources (JSON)'],
  ['exp1', 4, 'df.to_excel / pd.read_excel â€” Excel with pandas', 'N6hyN6BW6ao', 'pandas Pt 11: Reading/Writing Data to Different Sources (Excel)'],
  ['exp2', 1, 'requests.get + .json() â€” fetch a REST API (GitHub API)', 'bGMy1daYaBY', 'Python Requests Library: HTTP Requests Explained'],
  ['exp2', 2, 'sqlite3 connect / cursor / execute / read_sql_query', 'byHcYRpMgI4', 'SQLite Databases With Python â€” Full Course'],
  ['exp3', 1, 'df.isna / dropna / fillna â€” missing values', 'EaGbS7eWSs0', 'Pandas Tutorial 5: Handle Missing Data'],
  ['exp3', 2, 'Series.map + DataFrame.rename â€” encoding and renaming', 'E-dIG59vhe4', 'Custom Mapping Encoding: Map Categorical Data with Pandas'],
  ['exp3', 3, 'detecting outliers beyond a threshold', '7GuG9xQH_Gc', 'Outliers In Pandas â€” Z-Score, IQR'],
  ['exp3', 4, 're.split â€” regular expressions on text', 'K8L6KVGG-7o', 'Python Tutorial: re Module â€” Write and Match Regular Expressions'],
  ['exp4', 1, 'pd.MultiIndex.from_arrays on a Series, .loc tuple lookup', 'wJpnM5J29pc', 'Retrieving from a multi-index in Pandas'],
  ['exp4', 2, 'pd.MultiIndex.from_tuples, unstack() and stack()', 'UEV-twIby80', 'Pandas Stack and Unstack'],
  ['exp4', 3, 'pd.merge outer join + combine_first', 'iKVrSHph3Fs', 'Master Pandas merge() Like a Pro'],
  ['exp5', 1, 'seaborn scatterplot / histplot / boxplot / pairplot on iris', 'dLaP1QRbIGI', 'Seaborn for Data Visualization â€” Scatter, Line, Box Plot'],
  ['exp5', 2, 'plt.subplots, annotate, tight_layout, savefig', 'XFZRVnP-MTU', 'Matplotlib Tutorial (Part 10): Subplots'],
  ['exp5', 3, "df.plot(kind='bar') â€” bar chart", 'nKxLfUrkLE8', 'Matplotlib Tutorial (Part 2): Bar Charts'],
  ['exp5', 4, "df.plot(kind='bar', stacked=True) â€” stacked bar", 'r7sswKKMmro', 'Python Stacked Bar Chart Tutorial'],
  ['exp5', 5, 'sns.histplot and sns.kdeplot â€” histogram and density', 'gZMnvRhZ5yc', 'Seaborn Tutorial: Distribution Plots'],
  ['exp5', 6, 'plt.scatter and Series.corr', 'P8LsJpC32lg', 'Matplotlib Full Tutorial: Line, Bar, Scatter, Histogram + Subplots'],
  ['exp5', 7, 'sns.boxplot grouped by Department', '50SGBO3Psqk', 'Matplotlib Tutorial for Beginners â€” Box Plots'],
]

const out = []
let ok = 0
let bad = 0

for (const [exp, part, topic, id, why] of CANDIDATES) {
  const url = `https://www.youtube.com/watch?v=${id}`
  const oembed = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`

  let title = null
  let author = null
  let exists = false
  try {
    const r = await fetch(oembed, { headers: { 'user-agent': 'Mozilla/5.0' } })
    if (r.ok) {
      const j = await r.json()
      title = j.title || null
      author = j.author_name || null
      exists = Boolean(j.title)
    }
  } catch {
    exists = false
  }

  const rec = { exp, part, topic, id, url: exists ? url : '', why, title, author, exists }
  out.push(rec)
  if (exists) { ok++; console.log(`  [OK]   ${exp}-p${part}  ${id}  ${author} â€” ${title}`) }
  else { bad++; console.log(`  [FAIL] ${exp}-p${part}  ${id}  not verified â€” field left EMPTY`) }
}

console.log()
console.log(`${ok} verified, ${bad} failed of ${CANDIDATES.length}`)

const fs = await import('node:fs')
fs.writeFileSync('C:/Users/My Pc/AppData/Local/Temp/exp-run/youtube.json', JSON.stringify(out, null, 1))
console.log('-> youtube.json')
