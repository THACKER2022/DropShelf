import { createRoot } from 'react-dom/client'
import { Shelf } from './Shelf.tsx'
import type { ShelfBridge } from '../core/shelf.ts'
import './shelf.css'

declare global {
  interface Window { shelf: ShelfBridge }
}

createRoot(document.getElementById('root')!).render(<Shelf bridge={window.shelf} />)
