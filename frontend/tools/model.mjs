import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { Mesh, MeshStandardMaterial } from 'three'
import { body } from '../src/engine/models.js'
import { writeFileSync } from 'node:fs'
globalThis.FileReader = class {
  async readAsArrayBuffer(b) {
    this.result = await b.arrayBuffer()
    this.onloadend()
  }
}
const ambulance = new Mesh(body('Ambulance'), new MeshStandardMaterial({ vertexColors: true }))
ambulance.name = 'MarinaRescue'
writeFileSync(
  'public/assets/models/ambulance.glb',
  new Uint8Array(await new GLTFExporter().parseAsync(ambulance, { binary: true })),
)
