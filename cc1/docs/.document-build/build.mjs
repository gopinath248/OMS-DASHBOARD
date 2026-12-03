import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import sharp from 'sharp';

// compact_reference_guide preset; editorial_cover. Named overrides:
// TableText 9 pt/1.1; Source 9 pt/1.1; Code 8.5 pt/1.05; Figure max 7.2 in tall.
const root=path.resolve(nodeRepl.cwd,'cc1/docs');
const build=path.join(root,'.document-build');
const files=['PROJECT_ANALYSIS.md','API_REFERENCE.md','DATABASE_REFERENCE.md','SOURCE_INVENTORY.md'];
const texts=await Promise.all(files.map(f=>fs.readFile(path.join(root,f),'utf8')));
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const rels=[];const media=[];let body='',bookmark=0,figure=0,nextNumber=2;const numberedGroups=[];
const run=(s,props='')=>`<w:r>${props?`<w:rPr>${props}</w:rPr>`:''}<w:t xml:space="preserve">${esc(s)}</w:t></w:r>`;
const para=(content,style='Normal',extra='')=>`<w:p><w:pPr><w:pStyle w:val="${style}"/>${extra}</w:pPr>${content}</w:p>`;
const clean=s=>s.replace(/`([^`]+)`/g,'$1').replace(/\*\*([^*]+)\*\*/g,'$1').replace(/\[([^\]]+)\]\(([^)]+)\)/g,'$1');
const internal={'PROJECT_ANALYSIS.md':'analysis','API_REFERENCE.md':'api','DATABASE_REFERENCE.md':'database','SOURCE_INVENTORY.md':'source'};
function inline(s){
 const re=/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;let result='',last=0;
 for(const m of s.matchAll(re)){result+=run(s.slice(last,m.index));const t=m[0];
  if(t.startsWith('`'))result+=run(t.slice(1,-1),'<w:rStyle w:val="CodeChar"/>');
  else if(t.startsWith('**'))result+=run(t.slice(2,-2),'<w:b/>');
  else{const [,label,target]=t.match(/\[([^\]]+)\]\(([^)]+)\)/);const anchor=internal[target];
   if(anchor)result+=`<w:hyperlink w:anchor="${anchor}">${run(label,'<w:rStyle w:val="Hyperlink"/>')}</w:hyperlink>`;
   else{const id='rId'+(rels.length+10);let dest=target;
    if(!/^https?:/.test(dest)){const [f,frag]=dest.split('#');dest='file:///'+path.resolve(root,f).replaceAll('\\','/')+(frag?'#'+frag:'');}
    rels.push({id,target:dest,type:'hyperlink',external:true});result+=`<w:hyperlink r:id="${id}">${run(label,'<w:rStyle w:val="Hyperlink"/>')}</w:hyperlink>`;}
  }last=m.index+t.length;
 }return result+run(s.slice(last));
}
function heading(s,level=1,anchor){let mark='';if(anchor){bookmark++;mark=`<w:bookmarkStart w:id="${bookmark}" w:name="${anchor}"/><w:bookmarkEnd w:id="${bookmark}"/>`;}body+=para(mark+inline(s),'Heading'+level);}
const tableGeom=widths=>`<w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblInd w:w="120" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${['top','left','bottom','right','insideH','insideV'].map(e=>`<w:${e} w:val="single" w:sz="4" w:color="CBD5E1"/>`).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="80" w:type="dxa"/><w:bottom w:w="80" w:type="dxa"/><w:start w:w="120" w:type="dxa"/><w:end w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
function table(rows){
 const n=rows[0].length;const long=rows.slice(1).some(r=>r.some(c=>clean(c).length>155));
 if(long){for(const row of rows.slice(1)){heading(clean(row[0]),3);for(let i=1;i<n;i++)if(row[i])body+=para(run(clean(rows[0][i])+': ','<w:b/>')+inline(row[i]));}return;}
 let widths=n===2?[2700,6660]:n===3?[2300,3000,4060]:n===4?[1600,2500,2400,2860]:Array(n).fill(Math.floor(9360/n));
 if(clean(rows[0][0])==='Method')widths=[850,3000,2300,3210];
 widths[n-1]=9360-widths.slice(0,-1).reduce((a,b)=>a+b,0);
 body+='<w:tbl>'+tableGeom(widths)+rows.map((row,ri)=>`<w:tr><w:trPr>${ri===0?'<w:tblHeader/>':''}<w:cantSplit/></w:trPr>`+row.map((c,ci)=>`<w:tc><w:tcPr><w:tcW w:w="${widths[ci]}" w:type="dxa"/><w:vAlign w:val="center"/>${ri===0?'<w:shd w:fill="E8EEF5"/>':''}</w:tcPr>${para(ri===0?run(clean(c),'<w:b/>'):inline(c),'TableText')}</w:tc>`).join('')+'</w:tr>').join('')+'</w:tbl>'+para('','TableGap');
}
async function picture(file,label){
 const bytes=await fs.readFile(path.join(build,file));const meta=await sharp(bytes).metadata();
 let width=6.5,height=width*meta.height/meta.width;if(height>7.2){height=7.2;width=height*meta.width/meta.height;}
 const cx=Math.round(width*914400),cy=Math.round(height*914400);figure++;const name='image'+figure+'.png';const rid='rId'+(rels.length+10);
 rels.push({id:rid,target:'media/'+name,type:'image'});media.push({name,data:bytes});
 body+=para(run(label),'Caption','<w:keepNext/>');
 body+=para(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${figure}" name="${esc(label)}" descr="${esc(label)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${figure}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`,'Figure','<w:jc w:val="center"/>');
}
const names=['Application architecture','Authentication and application startup','Work-item creation and update','Leave request and review','DMS authentication, upload and download','Role-based navigation','Database relationships','Logical associations without foreign keys','Windows build and installation'];
let diagram=0;
async function markdown(text,part){const lines=text.split(/\r?\n/);let i=0,numberGroup=2;while(i<lines.length){const line=lines[i];
 if(!line.trim()){i++;continue;}
 if(line.startsWith('# ')){i++;continue;}
 if(line.startsWith('```')){const lang=line.slice(3).trim();const code=[];i++;while(i<lines.length&&!lines[i].startsWith('```'))code.push(lines[i++]);i++;
  if(lang==='mermaid'){if(diagram===6){for(let j=0;j<3;j++)await picture(`diagram-6-${j}.png`,`Figure 7${'abc'[j]}. Database relationships: ${['people and administration','projects and work','chat'][j]}`);}else await picture(`diagram-${diagram}.png`,`Figure ${diagram+1}. ${names[diagram]}`);diagram++;}
  else for(const l of code)body+=para(run(l),'Code');continue;}
 if(line.startsWith('|')){const rows=[];while(i<lines.length&&lines[i].startsWith('|')){let row=lines[i++].trim().slice(1,-1).split(/(?<!\\)\|/).map(x=>x.trim().replaceAll('\\|','|'));if(!row.every(x=>/^:?-+:?$/.test(x)))rows.push(row);}table(rows);continue;}
 const h=line.match(/^(#{2,4})\s+(.+)$/);if(h){const level=part===0?h[1].length-1:Math.min(3,h[1].length);let anchor=part===0&&/^\d+ /.test(h[2])?'chapter'+h[2].split(' ')[0]:undefined;heading(h[2],level,anchor);i++;continue;}
 const li=line.match(/^(\s*)([-*]|\d+\.)\s+(.+)$/);if(li){if(li[2]==='1.'){numberGroup=++nextNumber;numberedGroups.push(numberGroup);}const num=/\d/.test(li[2])?numberGroup:1;body+=para(inline(li[3]),'ListParagraph',`<w:numPr><w:ilvl w:val="${Math.min(2,Math.floor(li[1].length/2))}"/><w:numId w:val="${num}"/></w:numPr>`);i++;continue;}
 if(/^---+$/.test(line.trim())){i++;continue;}
 let s=line;i++;while(i<lines.length&&lines[i].trim()&&!/^(#|\||```|\s*[-*] |\s*\d+\. )/.test(lines[i]))s+=' '+lines[i++].trim();
 if(s.includes('Mermaid diagrams are provided as source'))s=s.replace('Mermaid diagrams are provided as source for a Mermaid-capable viewer; visual rendering was not exercised.','Mermaid diagrams were supplied as source in the Markdown analysis. This Word edition includes rendered diagrams, with the database relationships divided by domain for readability.');
 body+=para(inline(s),s.startsWith('Sources:')?'Source':'Normal');
 }}
body+=para(run('SMART CP'),'Kicker','<w:spacing w:before="1800" w:after="240"/><w:jc w:val="center"/>');
body+=para(run('Complete Project Analysis'),'Title','<w:jc w:val="center"/>');
body+=para(run('Architecture, workflows, features and integrations'),'Subtitle','<w:jc w:val="center"/>');
body+=para(run('Technical reference document'),'CoverMeta','<w:jc w:val="center"/>');
body+=para(run('27 November 2026'),'CoverMeta','<w:spacing w:before="700" w:after="160"/><w:jc w:val="center"/>');
body+=para(run('Source analysis • API reference • Database dictionary • Source inventory'),'CoverMeta','<w:jc w:val="center"/>');
body+=para(run('Based on the inspected working tree. Implementation findings distinguish completed behavior, partial features and local demonstrations.'),'Normal','<w:spacing w:before="600" w:after="120"/>');
body+=para('<w:r><w:br w:type="page"/></w:r>');
heading('Contents',1,'contents');
body+=para(run('Use these links or Word’s Navigation Pane to move through the document.'));
for(const m of texts[0].matchAll(/^## (\d+) (.+)$/gm))body+=para(`<w:hyperlink w:anchor="chapter${m[1]}">${run(m[1]+'. '+m[2],'<w:rStyle w:val="Hyperlink"/>')}</w:hyperlink>`,'Contents');
for(const [a,label]of [['api','Appendix A. API reference'],['database','Appendix B. Database reference'],['source','Appendix C. Source inventory']])body+=para(`<w:hyperlink w:anchor="${a}">${run(label,'<w:rStyle w:val="Hyperlink"/>')}</w:hyperlink>`,'Contents');
body+=para(run('Reference scope: 109 explicit API registrations, 29 runtime table definitions and 10 workspace package manifests. Source links point to files in this repository.'),'Source');
for(let p=0;p<4;p++){body+=para('<w:r><w:br w:type="page"/></w:r>');heading(['Project analysis','Appendix A. API reference','Appendix B. Database reference','Appendix C. Source inventory'][p],1,['analysis','api','database','source'][p]);await markdown(texts[p],p);}

const style=(id,size,before,after,line,color='202B36',bold=false,font='Calibri',extra='')=>`<w:style w:type="paragraph" ${id==='Normal'?'w:default="1" ':''}w:styleId="${id}"><w:name w:val="${id.replace(/Heading(\d)/,'heading $1')}"/>${id==='Normal'?'':'<w:basedOn w:val="Normal"/>'}<w:pPr><w:spacing w:before="${before*20}" w:after="${after*20}" w:line="${Math.round(line*240)}" w:lineRule="auto"/><w:widowControl/>${extra}</w:pPr><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}"/><w:sz w:val="${size*2}"/><w:color w:val="${color}"/>${bold?'<w:b/>':''}</w:rPr></w:style>`;
const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault></w:docDefaults>`+
style('Normal',11,0,6,1.25)+style('Title',30,0,10,1.1,'0B2545',true)+style('Subtitle',15,0,14,1.2,'1F4D78')+
[['Heading1',16,18,10,'2E74B5',0],['Heading2',13,14,7,'2E74B5',1],['Heading3',12,10,5,'1F4D78',2]].map(([id,s,b,a,c,l])=>style(id,s,b,a,1.25,c,true,'Calibri',`<w:keepNext/><w:keepLines/><w:outlineLvl w:val="${l}"/>`)).join('')+
style('ListParagraph',11,0,4,1.25)+style('TableText',9,0,3,1.1)+style('TableGap',4,0,4,1)+style('Source',9,4,4,1.1,'596579')+style('Code',8.5,0,2,1.05,'202B36',false,'Consolas','<w:shd w:fill="F4F6F9"/>')+style('Caption',9,8,5,1.1,'596579',true)+style('Figure',11,0,8,1)+style('CoverMeta',11,0,8,1.2,'596579')+style('Kicker',12,0,12,1.2,'2E74B5',true)+style('Contents',11,0,5,1.1)+style('Header',9,0,0,1,'596579')+style('Footer',9,0,0,1,'596579')+
`<w:style w:type="character" w:styleId="CodeChar"><w:name w:val="Inline code"/><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/><w:sz w:val="19"/></w:rPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="2E74B5"/><w:u w:val="single"/></w:rPr></w:style></w:styles>`;
const numbering=`<?xml version="1.0" encoding="UTF-8"?><w:numbering xmlns:w="${W}">`+[1,2].map(id=>`<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="multilevel"/>`+[0,1,2].map(l=>`<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${id===1?'bullet':'decimal'}"/><w:lvlText w:val="${id===1?'•':'%'+(l+1)+'.'}"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="${540+l*360}"/></w:tabs><w:ind w:left="${540+l*360}" w:hanging="271"/><w:spacing w:after="80" w:line="300" w:lineRule="auto"/></w:pPr></w:lvl>`).join('')+`</w:abstractNum><w:num w:numId="${id}"><w:abstractNumId w:val="${id}"/></w:num>`).join('')+'</w:numbering>';
const sect=`<w:sectPr><w:headerReference w:type="default" r:id="rId3"/><w:footerReference w:type="default" r:id="rId4"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/><w:titlePg/></w:sectPr>`;
const document=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body}${sect}</w:body></w:document>`;
const relationship=(id,type,target,external=false)=>`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${esc(target)}"${external?' TargetMode="External"':''}/>`;
const relDoc=`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`+relationship('rId1','styles','styles.xml')+relationship('rId2','numbering','numbering.xml')+relationship('rId3','header','header1.xml')+relationship('rId4','footer','footer1.xml')+rels.map(x=>relationship(x.id,x.type,x.target,x.external)).join('')+'</Relationships>';
const types=`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>`+[['document','document.main'],['styles','styles'],['numbering','numbering'],['header1','header'],['footer1','footer']].map(([n,t])=>`<Override PartName="/word/${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`).join('')+'</Types>';
const finalNumbering=numbering.replace('</w:numbering>',numberedGroups.map(id=>`<w:num w:numId="${id}"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`).join('')+'</w:numbering>');
const entries=[['[Content_Types].xml',types],['_rels/.rels',`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relationship('rId1','officeDocument','word/document.xml')}</Relationships>`],['word/document.xml',document],['word/styles.xml',styles],['word/numbering.xml',finalNumbering],['word/_rels/document.xml.rels',relDoc],['word/header1.xml',`<w:hdr xmlns:w="${W}">${para(run('SMART CP  |  PROJECT & TECHNICAL REFERENCE'),'Header')}</w:hdr>`],['word/footer1.xml',`<w:ftr xmlns:w="${W}">${para(run('Smart CP  •  27 November 2026   |   ')+`<w:fldSimple w:instr="PAGE">${run('1')}</w:fldSimple>`,'Footer','<w:jc w:val="right"/>')}</w:ftr>`],...media.map(x=>['word/media/'+x.name,x.data])];
// ZIP writer: UTF-8 filenames, raw DEFLATE, standard CRC32.
const crcTable=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^(n>>>1):n>>>1;return n>>>0;});
function crc(b){let c=0xffffffff;for(const x of b)c=crcTable[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
let offset=0;const locals=[],centrals=[];
for(const [name,value]of entries){const data=Buffer.isBuffer(value)?value:Buffer.from(value);const zip=zlib.deflateRawSync(data);const fname=Buffer.from(name);const sum=crc(data);const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(0x800,6);local.writeUInt16LE(8,8);local.writeUInt32LE(sum,14);local.writeUInt32LE(zip.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(fname.length,26);locals.push(local,fname,zip);const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x800,8);central.writeUInt16LE(8,10);central.writeUInt32LE(sum,16);central.writeUInt32LE(zip.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(fname.length,28);central.writeUInt32LE(offset,42);centrals.push(central,fname);offset+=local.length+fname.length+zip.length;}
const central=Buffer.concat(centrals);const end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);
const out=path.join(root,'Smart_CP_Complete_Project_Documentation.docx');await fs.writeFile(out,Buffer.concat([...locals,central,end]));
await fs.writeFile(path.join(build,'document.xml'),document);await fs.writeFile(path.join(build,'build-report.json'),JSON.stringify({out,sourceFiles:files,figures:figure,tables:(body.match(/<w:tbl>/g)||[]).length,paragraphs:(body.match(/<w:p>/g)||[]).length,preset:'compact_reference_guide',header:'editorial_cover',overrides:['TableText: 9 pt, 1.1 lines','Source: 9 pt, 1.1 lines','Code: 8.5 pt, 1.05 lines','Figure: max height 7.2 in']},null,2));
nodeRepl.write({out,figures:figure,bytes:(await fs.stat(out)).size});
