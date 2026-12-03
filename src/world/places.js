// What stands where: the buildings of every city and the machines inside them.
// A scenario can add its own machines: net.places = { khi: [...] } wins over this list.
export const PLACES = {
  khi: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['khi', 'khi-sw'] }, { id: 'office', type: 'office', name: 'Office', machines: ['office', 'office-sw', 'pc1', 'pc2', 'laptop'] }, { id: 'servers', type: 'servers', name: 'Data centre', machines: ['resolver', 'cdn'] }, { id: 'station', type: 'station', name: 'Sea cable station', machines: [], opens: 'world' }],
  lhe: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['lhe', 'lhe-sw'] }, { id: 'servers', type: 'servers', name: 'Web company', machines: ['web', 'dns-lhe'] }, { id: 'home', type: 'house', name: 'A home', machines: ['lhe-pc'] }],
  isb: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['isb', 'isb-sw'] }, { id: 'university', type: 'university', name: 'University', machines: ['isb-pc', 'mail', 'dns-isb'] }],
  pew: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['pew', 'pew-sw'] }, { id: 'shop', type: 'shop', name: 'A shop', machines: ['pew-pc'] }],
  uet: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['uet', 'uet-sw'] }, { id: 'hospital', type: 'hospital', name: 'Hospital', machines: ['uet-pc'] }],
  gwd: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['gwd', 'gwd-sw'] }, { id: 'port', type: 'portoffice', name: 'Port office', machines: ['gwd-pc'] }],
  mul: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['mul', 'mul-sw'] }, { id: 'farm', type: 'farm', name: 'Farm office', machines: ['mul-pc'] }],
  fsd: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['fsd', 'fsd-sw'] }, { id: 'mill', type: 'factory', name: 'Textile mill', machines: ['fsd-pc'] }],
  suk: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['suk', 'suk-sw'] }, { id: 'barrage', type: 'barrage', name: 'Barrage office', machines: ['suk-pc'] }],
  hyd: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['hyd', 'hyd-sw'] }, { id: 'school', type: 'school', name: 'A school', machines: ['hyd-pc'] }],
  gil: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['gil', 'gil-sw'] }, { id: 'hotel', type: 'hotel', name: 'A hotel', machines: ['gil-pc'] }],
  muz: [{ id: 'exchange', type: 'exchange', name: 'Internet exchange', machines: ['muz', 'muz-sw'] }, { id: 'shawls', type: 'shawls', name: 'A shawl shop', machines: ['muz-pc'] }],
  khr: [{ id: 'clinic', type: 'clinic', name: 'Village clinic', machines: ['khr', 'khr-sw', 'khr-pc'] }],
  mrs: [{ id: 'hall', name: 'Server room in Marseille', machines: ['mrs', 'mrs-sw', 'video', 'dns-vid', 'tld'] }],
  sin: [{ id: 'hall', name: 'Server room in Singapore', machines: ['sin', 'sin-sw', 'root', 'sin-pc'] }],
  ksg: [{ id: 'hall', name: 'Exchange in Kashgar', machines: ['ksg'] }]
};
export const placesOf = (net, city) => net?.places?.[city] || PLACES[city] || [];
// which city and building a machine is in
export function whereIs(net, id) { for (const city of new Set([...Object.keys(net?.places || {}), ...Object.keys(PLACES)])) for (const p of placesOf(net, city)) if (p.machines.includes(id)) return { city, place: p }; return null; }
