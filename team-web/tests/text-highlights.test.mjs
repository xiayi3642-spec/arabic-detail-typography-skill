import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const scope={};vm.runInNewContext(await readFile(new URL('../server/text-highlights.js',import.meta.url),'utf8'),scope);
const plan=(t,s=[],o={})=>JSON.parse(JSON.stringify(scope.planTypographyHighlights(t,s,o)));
test('multiple title lines receive one emphasis in total',()=>{assert.equal(plan(['شبكة شفافة','سهلة الاستخدام']).length,1)});
test('two ordinary benefits do not permit two highlights',()=>{assert.equal(plan(['راحة وجودة'],['سهلة الاستخدام ومتعددة الألوان']).length,1)});
test('one parameter takes priority over adjectives',()=>{const p=plan(['تصميم أنيق'],['عبوة من 5 قطع']);assert.equal(p.length,1);assert.equal(p[0].value,'5 قطع');assert.equal(p[0].field,'subtitle')});
test('two distinct parameters may be highlighted across title and subtitle',()=>{const p=plan(['سعة 2 لتر'],['قدرة 800 واط']);assert.equal(p.length,2);assert.equal(p[0].value,'2 لتر');assert.equal(p[1].value,'800 واط')});
test('repeated same parameter including Arabic digits and unit aliases counts once',()=>{assert.equal(plan(['طول 20 سم'],['الطول ٢٠ سنتيمتر']).length,1)});
test('uncertain copy cannot use the two-parameter exception',()=>{assert.equal(plan(['سعة 2 لتر'],['قدرة 800 واط'],{allowTwoParameters:false}).length,1)});
test('more than two parameters never expands the cap',()=>{assert.equal(plan(['سعة 2 لتر ووزن 1 كغ'],['قدرة 800 واط']).length,2)});
test('numbers without a parameter unit do not create extra highlights',()=>{assert.equal(plan(['أناقة عصرية'],['موديل 2026 إصدار 2']).length,1)});
test('title is preserved and emphasis is an exact substring',()=>{for(const p of plan(['تصميم أنيق 20 سم'],['قدرة 800 واط']))assert.equal(p.text.slice(p.start,p.end),p.value)});

test('Arabic and English unit aliases are the same parameter',()=>{assert.equal(plan(['سعة 2 لتر'],['السعة 2 L']).length,1)});
test('decimal separators and trailing zeros do not duplicate a parameter',()=>{assert.equal(plan(['وزن 1.50 kg'],['الوزن ١٫٥ كغ']).length,1)});
test('two different dimensions with the same unit remain two parameters',()=>{assert.equal(plan(['طول 20 سم'],['عرض 30 سم']).length,2)});
