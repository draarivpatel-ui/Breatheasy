const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const residenceLocation=/\b(?:living|residing)\s+in\s+(?:denver|minneapolis|seattle)\b|\bat\s+home\s+in\s+(?:denver|minneapolis|seattle)\b|\b(?:i|we)\s+(?:live|reside)\s+(?:in|near)\s+(?:denver|minneapolis|seattle)\b|\b(?:my|our)\s+(?:home|household|neighborhood)\s+(?:in|near)\s+(?:denver|minneapolis|seattle)\b/i;
test('README relative links exist and the public narrative avoids residence-location framing',()=>{
  const md=fs.readFileSync(path.join(root,'README.md'),'utf8');
  const missing=[];
  for(const m of md.matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g))
    if(!fs.existsSync(path.join(root,m[1])))missing.push(m[1]);
  assert.deepStrictEqual(missing,[]);
  for(const probe of [
    'Living in Denver, ozone matters.',
    'I built it after sorting air quality at home in Minneapolis.',
    'We live near Seattle.'
  ])assert.ok(residenceLocation.test(probe),probe);
  assert.ok(!residenceLocation.test('The forecast fixture is for Denver and the pollen source is a public health department.'));
  assert.ok(!residenceLocation.test(md),'README links a residence to a named place');
});
