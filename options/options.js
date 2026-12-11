import { PROVIDER_FREE_MODELS, getLlmConfig, saveLlmConfig, clearLlmConfig } from '../utils/llm_service.js';
const provider = document.querySelector('#provider');
const model = document.querySelector('#model');
const key = document.querySelector('#key');
const status = document.querySelector('[role=status]');
for (const id of Object.keys(PROVIDER_FREE_MODELS)) provider.add(new Option(id,id));
async function display(id) {
  const config = await getLlmConfig(id);
  if (id && provider.value !== id) return;
  provider.value = config.provider;
  document.querySelector('#models').replaceChildren(...PROVIDER_FREE_MODELS[config.provider].map(m => new Option(m.name,m.id)));
  model.value = config.model;
  key.value = '';
  key.placeholder = config.isConfigured ? 'Saved - leave blank to keep' : 'Enter API key';
}
function report(err) { status.textContent = err.message; }
provider.onchange = () => display(provider.value).catch(report);
document.querySelector('form').onsubmit = async e => {
  e.preventDefault();
  try { await saveLlmConfig(key.value,provider.value,model.value); await display(provider.value); status.textContent='Configuration saved.'; } catch(err) { report(err); }
};
document.querySelector('#clear').onclick = async () => {
  try { await clearLlmConfig(provider.value); await display(provider.value); status.textContent='Key removed.'; } catch(err) { report(err); }
};
display().catch(report);
