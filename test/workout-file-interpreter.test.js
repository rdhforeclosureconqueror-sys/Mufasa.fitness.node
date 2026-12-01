"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { validateFileInput, MAX_FILE_BYTES } = require("../src/services/workoutFileInput");
const { createWorkoutTextInterpreter } = require("../src/services/workoutTextInterpreter");
const png = { filename: "session.png", mimeType: "image/png", data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1ioAAAAASUVORK5CYII=" };
const pdf = { filename: "session.pdf", mimeType: "application/pdf", data: Buffer.from("%PDF-1.7\nfixture\n%%EOF\n").toString("base64") };
const text = "pushup 1 set 10 reps";
const raw = () => ({ transcription: text, fileWarnings: ["Check the cropped last line."], exercises: [{ name: "pushup", sourceText: text, setCountText: "1 set", sets: [{ reps: "10 reps", load: null, duration: null, distance: null }], questions: [] }], unresolved: [] });
function provider(output, inspect) { return async (_url, options) => { inspect?.(JSON.parse(options.body)); return { ok: true, json: async () => ({ output: [{ content: [{ type: "output_text", text: JSON.stringify(output) }] }] }) }; }; }
test("file validation accepts supported signatures and rejects mismatches, remote content, noncanonical encoding and excessive size", () => {
  assert.deepEqual(validateFileInput(png), png); assert.deepEqual(validateFileInput(pdf), pdf);
  const jpeg = { filename: "test.jpg", mimeType: "image/jpeg", data: Buffer.from([255,216,255,224]).toString("base64") }; assert.deepEqual(validateFileInput(jpeg), jpeg);
  const webp = { filename: "test.webp", mimeType: "image/webp", data: Buffer.from("RIFF0000WEBPVP8 ").toString("base64") }; assert.deepEqual(validateFileInput(webp), webp);
  for (const input of [null, {}, {...png,data:""}, {...png,data:"https://example.test/x.png"}, {...png,data:png.data+"\n"}, {...png,mimeType:"image/svg+xml"}, {...png,mimeType:"__proto__"}, {...png,filename:"../x.png"}, {...png,filename:"a.pdf"}, {...png,filename:"a\n.png"}, {...png,data:pdf.data}, {...pdf,data:Buffer.from("%PDF-1.7 encrypted").toString("base64")}, {...png,data:Buffer.alloc(MAX_FILE_BYTES+1).toString("base64")}]) assert.throws(()=>validateFileInput(input), error => error.status === 400);
});
for (const file of [png,pdf]) test(`${file.mimeType} uses direct bounded content, no provider file storage and requires original-file comparison`, async () => {
  let payload;
  const service = createWorkoutTextInterpreter({env:{OPENAI_API_KEY:"fixture"},fetchImpl:provider(raw(),p=>{payload=p;})});
  const draft = await service.interpretFile(file);
  assert.deepEqual(draft.exercises,[{name:"pushup",sets:[{reps:10}]}]); assert.equal(draft.transcription,text); assert.equal(draft.requiresReview,true); assert.equal(draft.generationMode,"ai_file"); assert.match(draft.questions[0],/original file/);assert.match(draft.questions[1],/cropped/);
  assert.equal(payload.store,false);assert.equal(payload.model,"gpt-4.1-mini");assert.equal(payload.text.format.strict,true);
  const content=payload.input[0].content[1];assert.equal(content.type,file===pdf?"input_file":"input_image");assert.equal(content.file_data||content.image_url,`data:${file.mimeType};base64,${file.data}`);assert.match(payload.instructions,/unreadable/);
});
test("unreadable file returns questions and zero exercises; malformed, invented measurements and oversized transcriptions fail closed", async () => {
  let output={transcription:"",fileWarnings:["Image is too blurry. Use a clearer photo."],exercises:[],unresolved:[]};
  const service=createWorkoutTextInterpreter({env:{OPENAI_API_KEY:"fixture"},fetchImpl:async(...args)=>provider(output)(...args)});
  assert.equal((await service.interpretFile(png)).exercises.length,0);
  output.transcription="Unreadable cropped workout"; assert.equal((await service.interpretFile(png)).exercises.length,0);
  for (const mutation of [r=>{r.exercises[0].sets[0].reps="100";},r=>{r.transcription="x".repeat(8001);},r=>{r.fileWarnings=[42];},r=>{delete r.transcription;},r=>{r.exercises=[];r.unresolved=[];r.transcription="";r.fileWarnings=[];}]) { output=raw();mutation(output);await assert.rejects(service.interpretFile(png),error=>error.status===422); }
});
test("provider timeout, refusal and failure do not turn into guessed workouts",async()=>{
 const env={OPENAI_API_KEY:"fixture"};
 for(const fetchImpl of [async()=>({ok:false}),async()=>({ok:true,json:async()=>({output:[{content:[{type:"refusal"}]}]})}),async()=>{const error=new Error("private provider details");error.name="AbortError";throw error;}]) await assert.rejects(createWorkoutTextInterpreter({env,fetchImpl}).interpretFile(png),error=>[422,502,504].includes(error.status)&&!error.message.includes("private provider"));
});
