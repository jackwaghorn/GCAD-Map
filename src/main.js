import { createApp } from 'vue'
import './style.css'
import App from './App.vue'

document.querySelectorAll('[data-nm-globe]').forEach(el => {
    createApp(App, { dataUrl: el.dataset.src }).mount(el)
})