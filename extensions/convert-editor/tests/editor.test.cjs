const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..','src');
function host(settings={}) {
  const state={settings:{api_key:'test-key',...settings},rows:new Map(),calls:[],logs:[],book:'book-1',status:200,finish:'stop',bad:false,terms:[],
    toc:[{id:'a',position:0},{id:'s_section_1',position:1},{id:'b',position:2},{id:'c',position:4}],
    chapters:{0:'Đoạn một.',2:'Đoạn hai.',4:'Đoạn ba.'}};
  const context=vm.createContext({JSON,Math,Date,String,Number,Array,Object,RegExp,parseInt,isNaN,
    Response:{success:data=>({code:0,data}),error:data=>({code:1,data})},
    localConfig:{getItem:k=>state.settings[k]??null},
    localBook:{getInfo:()=>({id:state.book,lastReadChapterIndex:0}),getTableOfContent:()=>state.toc,
      getChapterContent:p=>state.chapters[p]===undefined?null:{content:{raw:state.chapters[p]}}},
    localDatabase:{get:(b,t,k)=>state.rows.get(b+'|'+t+'|'+k)??null,
      count:(b,t)=>[...state.rows.keys()].filter(key=>key.startsWith(b+'|'+t+'|')).length,
      list:(b,t)=>[...state.rows.entries()].filter(([key])=>key.startsWith(b+'|'+t+'|')).map(([key,value])=>({key:key.slice((b+'|'+t+'|').length),value})),
      upsert:(b,t,k,v)=>{state.rows.set(b+'|'+t+'|'+k,v);return true;}},
    console:{log:s=>state.logs.push(s)},
    fetch:(url,options)=>{
      const body=JSON.parse(options.body);state.calls.push({url,options,body});
      const input=JSON.parse(body.messages[1].content).paragraphs.map(p=>typeof p==='string'?p:p.text);
      const reply=state.respond?state.respond(input):state.reply===undefined?input.map(x=>'Đã sửa: '+x):state.reply;
      const payload=state.payload?state.payload(input):{paragraphs:reply,terms:state.terms};
      return {ok:state.status===200,status:state.status,text:()=>state.status!==200?'{}':JSON.stringify({choices:[{finish_reason:state.finish,message:{content:state.bad?'invalid':JSON.stringify(payload)}}]})};
    }});
  // vBook 1.2.9 inlines only the entry script's imports; it has no runtime load().
  state.run=(name,...args)=>{
    const entry=fs.readFileSync(path.join(root,name),'utf8');
    const compiled=entry.replace(/load\(['"](.*?\.js)['"]\);?/g,(_,file)=>fs.readFileSync(path.join(root,file),'utf8'));
    vm.runInContext(compiled,context,{filename:name});
    return context.execute(...args);
  };
  return state;
}
test('live editing returns Vietnamese paragraphs and reuses saved results',()=>{
  const h=host();const a=h.run('translate.js','Hắn đối nàng nói.\nNàng gật đầu.','vi-convert','vi','chapterContent');
  assert.equal(a.code,0);assert.equal(a.data,'Đã sửa: Hắn đối nàng nói.\nĐã sửa: Nàng gật đầu.');
  assert.equal(h.calls.length,1);
  assert.equal(h.run('translate.js','Hắn đối nàng nói.','vi-convert','vi','chapterContent').code,0);
  assert.equal(h.calls.length,1);assert.equal(h.calls[0].url,'https://api.deepseek.com/chat/completions');
});
test('settings, model and book changes never reuse stale cache',()=>{
  const h=host();const run=()=>h.run('translate.js','Văn bản.','vi-convert','vi','chapterContent');
  run();h.settings.instructions='Giữ ta/ngươi';run();h.book='book-2';run();h.settings.translate_model='deepseek-v4-pro';run();
  assert.equal(h.calls.length,4);
});
test('missing key and provider failures do not cache or expose keys',()=>{
  const h=host({api_key:''});assert.equal(h.run('translate.js','Văn bản.','','vi','chapterContent').code,1);assert.equal(h.calls.length,0);
  for(const status of [401,402,429,500]){const a=host();a.status=status;const r=a.run('translate.js','Văn bản.','','vi','chapterContent');assert.equal(r.code,1);assert.equal(a.rows.size,0);assert.ok(!r.data.includes('test-key'));}
  for(const mode of ['bad','length']){const a=host();if(mode==='bad')a.bad=true;else a.finish='length';assert.equal(a.run('translate.js','Văn bản.','','vi','chapterContent').code,1);assert.equal(a.rows.size,0);}
});
test('nonchapter text is passed through without spending API calls',()=>{
  const h=host();assert.equal(h.run('translate.js','Tên truyện.','','vi','detail').data,'Tên truyện.');assert.equal(h.calls.length,0);
});
test('long paragraph is split safely and no chunk is lost',()=>{
  const h=host();const text=Array.from({length:1800},(_,i)=>'nội_dung_'+i).join(' ');const r=h.run('translate.js',text,'','vi','chapterContent');
  assert.equal(r.code,0);assert.ok(h.calls.length>1);
  const inputs=h.calls.flatMap(c=>JSON.parse(c.body.messages[1].content).paragraphs.map(p=>p.text));
  assert.equal(inputs.join(' '),text);assert.ok(inputs.every(s=>s.length<=4000));
});
test('batch uses inclusive one-based TOC order and shares cache with live reader',()=>{
  const h=host({chapter_from:'2',chapter_to:'3'});h.chapters[2]='<p>Đoạn hai.</p><p>Dòng khác.</p>';
  const r=h.run('batch.js');assert.equal(r.code,0);assert.equal(h.calls.length,2);
  const before=h.calls.length;assert.equal(h.run('translate.js','Đoạn hai.\nDòng khác.','','vi','chapterContent').code,0);assert.equal(h.calls.length,before);
  assert.ok(!h.calls.some(c=>c.options.body.includes('Đoạn một.')));
});
test('batch rejects invalid ranges before spending money; missing chapters are reported',()=>{
  for(const settings of [{chapter_from:'3',chapter_to:'2'},{chapter_from:'0',chapter_to:'1'},{chapter_from:'1x',chapter_to:'2'},{chapter_from:'1',chapter_to:'4'}]){
    const h=host(settings);assert.equal(h.run('batch.js').code,1);assert.equal(h.calls.length,0);
  }
  const h=host({chapter_from:'1',chapter_to:'3'});delete h.chapters[2];assert.equal(h.run('batch.js').code,1);assert.equal(h.calls.length,2);
});
test('batch stops on API error and resumes from saved paragraphs',()=>{
  const h=host({chapter_from:'1',chapter_to:'2'});h.status=402;assert.equal(h.run('batch.js').code,1);assert.equal(h.calls.length,1);
  h.status=200;assert.equal(h.run('batch.js').code,0);const n=h.calls.length;assert.equal(h.run('batch.js').code,0);assert.equal(h.calls.length,n);
});
test('missing, extra, empty or nonstring output paragraphs never enter cache',()=>{
  for(const reply of [[],['a','b'],[''],[null],[99]]){
    const h=host();h.reply=reply;assert.equal(h.run('translate.js','Nội dung.','','vi','chapterContent').code,1);assert.equal(h.rows.size,0);
  }
});
test('cached data is checked against exact input even when keys collide or rows are corrupted',()=>{
  const h=host();h.run('translate.js','Nội dung.','','vi','chapterContent');
  const key=[...h.rows.keys()][0];const row=JSON.parse(h.rows.get(key));row.source='Một đoạn khác';h.rows.set(key,JSON.stringify(row));
  h.run('translate.js','Nội dung.','','vi','chapterContent');assert.equal(h.calls.length,2);
  h.rows.set(key,'broken');h.run('translate.js','Nội dung.','','vi','chapterContent');assert.equal(h.calls.length,3);
});
test('actions and config expose a preview and use book-specific settings',()=>{
  const h=host({chapter_from:'2',chapter_to:'3'});h.toc[2].title={raw:'Chương hai'};h.toc[3].title={raw:'Chương ba'};
  const cfg=h.run('config.js');assert.equal(cfg.code,0);assert.ok(cfg.data['instructions_book-1']);
  const action=h.run('action.js');assert.match(action.data.edit_range.description,/Chương hai/);assert.match(action.data.edit_range.description,/Chương ba/);
  h.book='';assert.equal(Object.keys(h.run('action.js').data).length,0);
});
test('editable system prompt expands DeepSeek Translate placeholders and keeps output contract',()=>{
  const h=host({system_prompt:'Biên tập {source_language} -> {target_language}\n{style_prompt}\n{source_prompt}\n{custom_instruction}\n{memory_prompt}',
    'instructions_book-1':'Giữ xưng hô ta/ngươi', 'glossary_book-1':'Trúc Cơ: giữ nguyên'});
  h.run('translate.js','Văn bản.','','vi','chapterContent');
  const prompt=h.calls[0].body.messages[0].content;
  assert.match(prompt,/Giữ xưng hô ta\/ngươi/);assert.match(prompt,/Trúc Cơ/);
  assert.ok(!/\{(?:source_language|target_language|style_prompt|source_prompt|custom_instruction|memory_prompt)\}/.test(prompt));
  assert.match(prompt,/JSON/);assert.match(prompt,/paragraphs/);
  const cfg=h.run('config.js').data;assert.ok(cfg.system_prompt);assert.equal(cfg.editing_prompts.mode,'database');
});
test('custom genre prompts appear in picker and invalidate cache when edited',()=>{
  const h=host();h.rows.set('|editing_prompts|cung-dau','Cổ phong tiết chế, giữ vai vế cung đình.');
  assert.ok(h.run('style.js').data.some(x=>x.id==='cung-dau'));
  h.settings.translate_style='cung-dau';h.run('translate.js','Văn bản.','','vi','chapterContent');
  assert.match(h.calls[0].body.messages[0].content,/vai vế cung đình/);
  h.rows.set('|editing_prompts|cung-dau','Câu ngắn gọn, không suy đoán vai vế.');
  h.run('translate.js','Văn bản.','','vi','chapterContent');assert.equal(h.calls.length,2);
  h.settings.system_prompt='Chỉ sửa cú pháp {custom_instruction}';h.run('translate.js','Văn bản.','','vi','chapterContent');assert.equal(h.calls.length,3);
});
test('language declaration passes the host base-language gate for a Vietnamese convert book',()=>{
  const h=host();const languages=h.run('language.js').data;
  const target=languages.find(l=>l.type==='to');
  const primary=id=>String(id).replace(/_/g,'-').split('-')[0].toLowerCase();
  // vBook 1.2.9 i4j.g() compares Locale.getLanguage(), not the full extension ID.
  assert.equal(primary('vi-convert'),'vi');
  assert.notEqual(primary(target.id),'vi','target must differ at the base-language level or the host never calls translate.js');
  assert.ok(languages.some(l=>l.type==='from' && primary(l.id)==='vi'));
  assert.match(target.name,/Việt/);
  const result=h.run('translate.js','Hắn đối nàng nói.','vi',target.id,'chapterContent');
  assert.equal(result.code,0);assert.equal(h.calls.length,1);
  assert.match(h.calls[0].body.messages[0].content,/tiếng Việt tự nhiên/);
});
test('language diagnostic explains cached batch results versus live display without calling API',()=>{
  const h=host({translate_from_language:'vi',translate_to_language:'vi'});
  let r=h.run('check-language.js');assert.equal(r.code,1);assert.match(r.data,/Tiếng Việt – biên tập/);
  h.settings.translate_to_language='qaa';r=h.run('check-language.js');assert.equal(r.code,0);assert.match(r.data,/tải lại chương/);assert.equal(h.calls.length,0);
});
test('names and places are learned in the same call, reused by the next paragraph and isolated by book',()=>{
  const h=host();h.terms=[['character','Lâm Phàm'],['place','Thanh Vân Sơn']];
  h.run('translate.js','Lâm Phàm đến Thanh Vân Sơn.','vi','qaa','chapterContent');
  assert.equal(h.calls.length,1);
  assert.equal(h.rows.get('book-1|ce_characters|Lâm Phàm'),'Lâm Phàm');
  assert.equal(h.rows.get('book-1|ce_places|Thanh Vân Sơn'),'Thanh Vân Sơn');
  h.terms=[];h.run('translate.js','Lâm Phàm quay lại.','vi','qaa','chapterContent');
  assert.match(h.calls[1].body.messages[0].content,/BỘ NHỚ/);assert.match(h.calls[1].body.messages[0].content,/Lâm Phàm/);
  assert.ok(!h.calls[1].body.messages[0].content.includes('Thanh Vân Sơn'));
  h.book='book-2';h.run('translate.js','Lâm Phàm quay lại.','vi','qaa','chapterContent');
  assert.ok(!h.calls[2].body.messages[0].content.includes('Lâm Phàm'));
});
test('auto memory never overwrites manual canonical names and does not invalidate already paid cache',()=>{
  const h=host();h.rows.set('book-1|ce_characters|Lâm Phàm','Lâm Phàm (giữ đúng tên)');h.terms=[['character','Lâm Phàm']];
  h.run('translate.js','Lâm Phàm xuất hiện.','vi','qaa','chapterContent');
  assert.equal(h.rows.get('book-1|ce_characters|Lâm Phàm'),'Lâm Phàm (giữ đúng tên)');
  h.run('translate.js','Lâm Phàm xuất hiện.','vi','qaa','chapterContent');assert.equal(h.calls.length,1);
  h.settings.memory_revision='2';h.run('translate.js','Lâm Phàm xuất hiện.','vi','qaa','chapterContent');assert.equal(h.calls.length,2);
});
test('memory rejects invented, generic, excessively long or unsupported terms',()=>{
  const h=host();h.terms=[['character','Không Có Trong Truyện'],['character','Hắn'],['url','Lâm Phàm'],['place','A'.repeat(100)],['character','Lâm Phàm']];
  h.run('translate.js','Lâm Phàm đi rồi.','vi','qaa','chapterContent');
  const memory=[...h.rows.keys()].filter(k=>/\|ce_(characters|places|terms)\|/.test(k));
  assert.deepEqual(memory,['book-1|ce_characters|Lâm Phàm']);
});
test('compact default prompt and disabled thinking use one request for a normal long chapter',()=>{
  const h=host();h.run('translate.js','A'.repeat(3900)+'\n'+'B'.repeat(3900),'vi','qaa','chapterContent');
  assert.equal(h.calls.length,1);assert.equal(h.calls[0].body.thinking.type,'disabled');
  assert.ok(h.calls[0].body.messages[0].content.length<1450);
});
test('memory switches disable learning or recall without extra calls',()=>{
  const h=host({auto_memory:'false'});h.terms=[['character','Lâm Phàm']];h.run('translate.js','Lâm Phàm đến.','vi','qaa','chapterContent');
  assert.equal([...h.rows.keys()].filter(k=>k.includes('|ce_characters|')).length,0);
  h.settings.use_memory='false';h.rows.set('book-1|ce_characters|Lâm Phàm','Tên chuẩn');
  h.run('translate.js','Lâm Phàm đi.','vi','qaa','chapterContent');assert.ok(!h.calls[1].body.messages[0].content.includes('Tên chuẩn'));
});
test('out-of-order indexed paragraphs are aligned by ID without dropping text',()=>{
  const h=host();h.respond=()=>[{id:1,text:'Đoạn B đã sửa.'},{id:0,text:'Đoạn A đã sửa.'}];
  const r=h.run('translate.js','Đoạn A.\nĐoạn B.','vi','qaa','chapterContent');assert.equal(r.code,0);assert.equal(r.data,'Đoạn A đã sửa.\nĐoạn B đã sửa.');assert.equal(h.calls.length,1);
});
test('paragraph count failures retry smaller groups at most twice and keep successful text cached',()=>{
  const h=host();h.respond=input=>input.length>1?['Bị gộp thành một đoạn.']:[{id:0,text:'Đã sửa: '+input[0]}];
  const r=h.run('translate.js','Đoạn A.\nĐoạn B.','vi','qaa','chapterContent');assert.equal(r.code,0);assert.equal(h.calls.length,3);
  assert.equal(r.data,'Đã sửa: Đoạn A.\nĐã sửa: Đoạn B.');
  h.run('translate.js','Đoạn A.\nĐoạn B.','vi','qaa','chapterContent');assert.equal(h.calls.length,3);
  const bad=host();bad.respond=()=>[];assert.equal(bad.run('translate.js','A\nB\nC\nD','vi','qaa','chapterContent').code,1);assert.ok(bad.calls.length<=3);assert.equal(bad.rows.size,0);
});
test('successful repair half is cached even if the other half hits a billing error',()=>{
  const h=host();h.respond=input=>{
    if(input.length>1)return [];
    if(input[0]==='B')h.status=402;
    return [{id:0,text:'Sửa '+input[0]}];
  };
  assert.equal(h.run('translate.js','A\nB','vi','qaa','chapterContent').code,1);assert.equal(h.calls.length,3);
  assert.equal([...h.rows.keys()].filter(k=>k.includes('|edited_paragraphs|')).length,1);
  h.status=200;h.respond=input=>input.map((t,id)=>({id,text:'Sửa '+t}));
  assert.equal(h.run('translate.js','A\nB','vi','qaa','chapterContent').data,'Sửa A\nSửa B');assert.equal(h.calls.length,4);
});
test('duplicate paragraph IDs are rejected and automatic memory respects per-table limit',()=>{
  const h=host();h.respond=()=>[{id:0,text:'A'},{id:0,text:'B'}];
  assert.equal(h.run('translate.js','A\nB','vi','qaa','chapterContent').code,1);assert.equal(h.rows.size,0);
  const full=host();for(let i=0;i<200;i++)full.rows.set('book-1|ce_characters|Nhân Vật '+i,'Nhân Vật '+i);
  full.terms=[['character','Lâm Phàm']];assert.equal(full.run('translate.js','Lâm Phàm đến.','vi','qaa','chapterContent').code,0);
  assert.ok(!full.rows.has('book-1|ce_characters|Lâm Phàm'));
});

test('fresh install exposes API settings globally and in a book with native single-pass imports',()=>{
  const h=host({api_key:''});
  for (const book of ['', 'book-1']) {
    h.book=book;
    const result=h.run('config.js');
    assert.equal(result.code,0);
    assert.equal(result.data.api_key.mode,'input');
    assert.equal(result.data.api_key.default,'');
    assert.equal(result.data.use_memory.mode,'toggle');
    assert.ok(result.data.system_prompt);
  }
  assert.equal(h.calls.length,0);
});

test('opening repaired settings preserves the saved API key and paid editing cache',()=>{
  const h=host();
  h.run('translate.js','Lâm Phàm đến.','vi','qaa','chapterContent');
  const saved=[...h.rows.entries()].filter(([key])=>key.includes('|edited_paragraphs|'));
  h.run('config.js');
  assert.equal(h.settings.api_key,'test-key');
  assert.deepEqual([...h.rows.entries()].filter(([key])=>key.includes('|edited_paragraphs|')),saved);
  assert.equal(h.run('translate.js','Lâm Phàm đến.','vi','qaa','chapterContent').code,0);
  assert.equal(h.calls.length,1);
});

test('broken short sentence lines become one paragraph before editing and reuse cache',()=>{
  const h=host();
  h.respond=input=>input.map((text,id)=>({id,text}));
  const raw='tu vi\ntừ nguyên anh trung kỳ';
  assert.equal(h.run('translate.js',raw,'vi','qaa','chapterContent').data,'tu vi từ nguyên anh trung kỳ');
  const sent=JSON.parse(h.calls[0].body.messages[1].content).paragraphs;
  assert.equal(sent.length,1);assert.equal(sent[0].text,'tu vi từ nguyên anh trung kỳ');
  h.run('translate.js',raw,'vi','qaa','chapterContent');assert.equal(h.calls.length,1);
  const html=host();html.respond=input=>input;
  assert.equal(html.run('translate.js','<p>tu vi</p><p>từ nguyên anh trung kỳ</p>','vi','qaa','chapterContent').data,'tu vi từ nguyên anh trung kỳ');
});

test('line repair preserves blank boundaries, complete sentences, dialogue, headings and lists',()=>{
  for (const raw of [
    'tu vi\n\ntừ nguyên anh trung kỳ', 'Hắn gật đầu.\nrồi đi ra ngoài.',
    'Hắn hỏi:\nngươi là ai?', '“tu vi\ntừ nguyên anh trung kỳ”',
    '— tu vi\ntừ nguyên anh trung kỳ', 'Chương 242\nđột phá nguyên anh',
    '1. tu vi\ntừ nguyên anh trung kỳ', 'tu vi\nTừ Nguyên Anh trung kỳ',
    'Đây là một đoạn văn chưa có dấu chấm nhưng rất dài và đủ ngữ cảnh để giữ riêng thay vì tùy tiện nối với một đoạn kể khác\ntừ phía xa hắn đi tới'
  ]) {
    const h=host();h.respond=input=>input;
    h.run('translate.js',raw,'vi','qaa','chapterContent');
    assert.equal(JSON.parse(h.calls[0].body.messages[1].content).paragraphs.length,2,raw);
  }
});

test('line rule also applies to saved custom prompts and output cannot introduce soft wraps',()=>{
  const h=host({system_prompt:'Giữ tên và đủ nội dung.'});
  h.respond=()=>[{id:0,text:'tu vi\r\ntừ nguyên anh trung kỳ'}];
  assert.equal(h.run('translate.js','tu vi từ nguyên anh trung kỳ','vi','qaa','chapterContent').data,'tu vi từ nguyên anh trung kỳ');
  assert.match(h.calls[0].body.messages[0].content,/không ngắt dòng giữa câu/);
});

test('range action and live reader share the normalized sentence cache',()=>{
  const h=host({chapter_from:'1',chapter_to:'1'});
  h.chapters[0]='tu vi\ntừ nguyên anh trung kỳ';h.respond=input=>input;
  assert.equal(h.run('batch.js').code,0);
  assert.equal(h.run('translate.js',h.chapters[0],'vi','qaa','chapterContent').data,'tu vi từ nguyên anh trung kỳ');
  assert.equal(h.calls.length,1);
});

test('missing indexed paragraphs are repaired alone and validated IDs are not paid for again',()=>{
  const h=host();h.respond=input=>input.map((t,id)=>({id,text:'Sửa '+t})).filter((_,i)=>input.length===1||i!==1);
  const result=h.run('translate.js','Đoạn A.\nĐoạn B.\nĐoạn C.','vi','qaa','chapterContent');
  assert.equal(result.code,0);assert.equal(result.data,'Sửa Đoạn A.\nSửa Đoạn B.\nSửa Đoạn C.');
  assert.equal(h.calls.length,2);
  assert.deepEqual(JSON.parse(h.calls[1].body.messages[1].content).paragraphs.map(x=>x.text),['Đoạn B.']);
});

test('partial indexed repair survives billing failure and resumes only missing paragraphs',()=>{
  const h=host();h.respond=input=>{
    if(input.length===1)h.status=402;
    return input.map((t,id)=>({id,text:'Sửa '+t})).filter((_,i)=>i!==1);
  };
  assert.equal(h.run('translate.js','A.\nB.\nC.','vi','qaa','chapterContent').code,1);
  assert.equal([...h.rows.keys()].filter(k=>k.includes('|edited_paragraphs|')).length,2);
  h.status=200;h.respond=input=>input.map((t,id)=>({id,text:'Sửa '+t}));
  assert.equal(h.run('translate.js','A.\nB.\nC.','vi','qaa','chapterContent').data,'Sửa A.\nSửa B.\nSửa C.');
  assert.deepEqual(JSON.parse(h.calls.at(-1).body.messages[1].content).paragraphs.map(x=>x.text),['B.']);
});

test('duplicate IDs are never cached while other unique IDs can be repaired safely',()=>{
  const h=host();h.respond=input=>input.length===3?[{id:0,text:'Không tin 1'},{id:0,text:'Không tin 2'},{id:2,text:'Sửa C.'}]:input.map((t,id)=>({id,text:'Sửa '+t}));
  const result=h.run('translate.js','A.\nB.\nC.','vi','qaa','chapterContent');
  assert.equal(result.code,0);assert.equal(result.data,'Sửa A.\nSửa B.\nSửa C.');
  assert.ok(![...h.rows.values()].some(v=>v.includes('Không tin')));
});

test('single paragraph compatibility accepts a text envelope and batch size one',()=>{
  const h=host({paragraph_batch_size:'1'});h.payload=input=>({text:'Sửa '+input[0]});
  const result=h.run('translate.js','A.\nB.\nC.','vi','qaa','chapterContent');
  assert.equal(result.code,0);assert.equal(result.data,'Sửa A.\nSửa B.\nSửa C.');assert.equal(h.calls.length,3);
  assert.ok(h.calls.every(c=>JSON.parse(c.body.messages[1].content).paragraphs.length===1));
  assert.equal(h.run('config.js').data.paragraph_batch_size.mode,'select');
});

test('failed format retries stay bounded and expose counts, never the API key or raw prose',()=>{
  const h=host();h.respond=()=>[];
  const result=h.run('translate.js','A.\nB.\nC.\nD.','vi','qaa','chapterContent');
  assert.equal(result.code,1);assert.ok(h.calls.length<=3);
  assert.match(h.logs.join('\n'),/cần 4.*nhận 0/);
  assert.match(result.data,/1 đoạn/);assert.ok(!result.data.includes('test-key'));
});
