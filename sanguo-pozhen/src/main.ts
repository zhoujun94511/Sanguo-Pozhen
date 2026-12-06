import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import './style.css';

function mountApp() {
  const root = document.getElementById('app');
  if (!root) return;
  const app = createApp(App);
  app.use(createPinia());
  app.mount(root);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountApp, { once: true });
} else {
  mountApp();
}
