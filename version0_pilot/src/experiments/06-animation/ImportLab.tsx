import type { WebGLRenderer } from 'three'
import PivotLab from './index'
export default function ImportLab({ renderer }: { renderer: WebGLRenderer }) {
  return <PivotLab renderer={renderer} imports />
}
