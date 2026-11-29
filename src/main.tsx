import { render } from 'preact'
import './index.css'
import App from './App.tsx'

// শেলের sr-only h1 শুধু JS-ছাড়া ক্রলারের জন্য — অ্যাপ চালু হলে সরিয়ে দিই,
// যাতে রেন্ডার হওয়া পেজে ঠিক একটাই h1 (লোগো) থাকে।
document.querySelector('#root .sr-only')?.remove();
render(<App />, document.getElementById('root')!)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {})
  })
}
