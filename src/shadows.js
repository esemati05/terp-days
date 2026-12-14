// shadows.js: one sun shadow map that follows the player. An orthographic camera looks down the sun direction over
// a box around the player (objects on layer 1 — sky, leaves, light beams — cast no shadow); the scene's depth is rendered into a depth texture, and every material reads it through
// shadowAt() in look.js. The box snaps to whole texels so shadow edges don't crawl as you walk.
import * as THREE from 'three';
import { U } from './look.js';

export function createShadows(renderer, size = 2048, half = 130) {
  const rt = new THREE.WebGLRenderTarget(size, size);
  rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
  const cam = new THREE.OrthographicCamera(-half, half, half, -half, 300, 900);
  const depthMat = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  U.uShadowMap.value = rt.depthTexture; U.uShadowTexel.value = 1 / size; U.uShadowOn.value = 1;
  const texel = (2 * half) / size, tmp = new THREE.Vector3(), q = new THREE.Quaternion();
  function update(scene, center) {
    const dir = U.uSunDir.value;
    // snap the centre to the shadow texel grid in light space
    cam.position.copy(dir).multiplyScalar(600).add(center);
    cam.lookAt(center);
    q.copy(cam.quaternion).invert();
    tmp.copy(center).applyQuaternion(q);
    tmp.x = Math.round(tmp.x / texel) * texel; tmp.y = Math.round(tmp.y / texel) * texel;
    tmp.applyQuaternion(cam.quaternion);
    cam.position.copy(dir).multiplyScalar(600).add(tmp); cam.lookAt(tmp);
    cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    U.uShadowMatrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    scene.overrideMaterial = depthMat;
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
    scene.overrideMaterial = null;
  }
  return { update, camera: cam };
}
