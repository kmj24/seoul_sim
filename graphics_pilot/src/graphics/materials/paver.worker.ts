import { generatePavers } from './paverData'

const data = generatePavers()
self.postMessage(data, { transfer: [data.color.buffer, data.normal.buffer, data.orm.buffer] })
