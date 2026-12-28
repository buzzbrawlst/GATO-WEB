/* See-through walls. Anything solid between the camera and Gato dissolves around him, so the camera never has to jump. */
window.GatoThrough = ({ T }) => {
  const { lerp } = window.Gato, uniforms = { uGato: { value: new T.Vector3() }, uDepth: { value: 1 }, uRadius: { value: 1 }, uFeet: { value: 0 }, uUp: { value: [0, 1, 0, 0] }, uClear: { value: 0 } }, at = new T.Vector3(); let k = 0;
  return {
    /* call once for each material that can block the view */
    patch(mat) {
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, uniforms);
        sh.fragmentShader = sh.fragmentShader.replace("void main() {", `uniform vec3 uGato; uniform float uDepth, uRadius, uFeet, uClear, uUp[4];\nvoid main() {`).replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
          if (uClear > .004) {
            float height = dot(vec3(uUp[0], uUp[1], uUp[2]), -vViewPosition) + uUp[3];
            float nearer = smoothstep(.45, 1.1, uDepth - vViewPosition.z) * smoothstep(.0, .25, height - uFeet);
            float hole = uClear * nearer * (1. - smoothstep(.55, 1., distance(gl_FragCoord.xy, uGato.xy) / uRadius));
            if (fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) < hole) discard;
          }`);
      };
    },
    update(camera, gl, p, blocked, dt) {
      k = lerp(k, blocked ? 1 : 0, 1 - Math.exp(-(blocked ? 11 : 6) * dt)); uniforms.uClear.value = k * 1.02; const e = camera.matrixWorld.elements, w = gl.domElement.width, h = gl.domElement.height;
      uniforms.uUp.value = [e[1], e[5], e[9], e[13]]; uniforms.uFeet.value = p.y - .62; at.set(p.x, p.y + .15, p.z).applyMatrix4(camera.matrixWorldInverse); uniforms.uDepth.value = -at.z; at.applyMatrix4(camera.projectionMatrix); uniforms.uGato.value.set((at.x + 1) / 2 * w, (at.y + 1) / 2 * h, 0); uniforms.uRadius.value = Math.min(h * .62, Math.max(w, h) * .5);
    },
  };
};
