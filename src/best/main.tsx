import { render } from 'preact'
import { admin } from '../admin/admin'
import { Page } from './page'

await admin
render(<Page />, document.getElementById('page')!)
