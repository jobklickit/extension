const assert = require("node:assert/strict");
const { reviewApplication, approvedAnswers } = require("../src/answers.js");
const origin = "https://careers.example";
global.location = { origin, protocol: "https:" };
global.getComputedStyle = () => ({ visibility:"visible", opacity:"1" });
const field = (question, value, props={}) => ({
  labels:[{textContent:question}], type:"textarea", value, closest:() => null,
  getClientRects:() => [{}], getAttribute:() => null, ...props
});
const fields = [
  field("Erfahrung mit Python?", "3 Jahre"),
  field("Start date", "2027-01-01", {type:"date"}),
  field("Why do you want to work here?", "Research"),
  field("Skills", "x", {type:"password"}),
  field("Skills", "x", {autocomplete:"one-time-code"}),
  field("Motivation", "x", {getClientRects:()=>[]}),
  field("Erfahrung mit SQL", "x", {name:"salary"}),
  field("Skills", "person@example.com"),
  field("Gehalt", "50000"),
  field("Name", "Sam"),
  field("Experience with disability", "private"),
  field("Skills", "x", {type:"file"}),
  field("Motivation", "x", {disabled:true})
];
Object.defineProperty(fields[3], "value", { get() { throw Error("Password was read"); } });
global.document = { querySelectorAll:() => fields };
assert.deepEqual(reviewApplication("https://other.example"), []);
const result = reviewApplication(origin);
assert.deepEqual(result.map(x => x.answer), ["3 Jahre","2027-01-01","Research"]);
const rows = result.map(({question,answer}) => ({ question, check:{checked:false}, editor:{value:answer} }));
assert.deepEqual(approvedAnswers(rows), []);
rows[0].check.checked = true;
rows[0].editor.value = " 2 Jahre ";
assert.deepEqual(approvedAnswers(rows), [{question:"Erfahrung mit Python?", answer:"2 Jahre"}]);
location.protocol = "http:";
assert.deepEqual(reviewApplication(origin), []);
