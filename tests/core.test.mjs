import test from 'node:test';
import assert from 'node:assert/strict';
import {ComponentState} from '../utils/component_state.js';
import {safeHtmlTextReplace,detectSimpleStyleEdit} from '../utils/text_editor.js';
import {safeParseJson} from '../utils/llm_service.js';
test('edits and reset invalidate previous revision without changing original',()=>{
  const state=new ComponentState();
  state.setElement(null,{tag:'P'},'<p>One</p>','p {}');
  const revision=state.revision;
  state.updateCurrent('<p>Two</p>','p {}');
  assert.ok(state.revision>revision);
  assert.equal(state.original.html,'<p>One</p>');
  state.resetToOriginal();
  assert.equal(state.current.html,state.original.html);
});
test('local text edits preserve URLs',()=>{
  const r=safeHtmlTextReplace('<a href="/Old">Old</a>','Old','New');
  assert.equal(r.html,'<a href="/Old">New</a>');
});
test('simple style edit does not require a provider',()=>{
  assert.ok(detectSimpleStyleEdit('make background blue','<div>Hello</div>',''));
});
test('JSON response parsing accepts structured output',()=>{
  assert.equal(safeParseJson('{"html":"<p>ok</p>","css":"","changes":[]}').html,'<p>ok</p>');
});
