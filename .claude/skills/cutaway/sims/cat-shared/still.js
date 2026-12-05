// The cat posed like the reference, on the green studio, for the still loop. ?az=&el=&d= override the camera.
import {runSim} from '../kit/runtime.js';
import {ORANGE_TO, PAPER_GREEN, retint} from '../green/look.js';
import {PAL} from '../tarantula-shared/parts.js';
import {createStage, PAPER} from '../tarantula-shared/stage.js';
import {buildCat, FLOOR_Y, legAngles} from './cat.js';

const D2R = Math.PI / 180;
Object.assign(PAL, {orange: ORANGE_TO});
Object.assign(PAPER, PAPER_GREEN);

// the reference pose: the near front paw planted ahead, the far front paw lifted and curled, the far hind leg
// stepping under the belly, the near hind leg back
export const REF_FEET = [
  {foot: [0.6, FLOOR_Y + 0.085], last: 0.12, paw: 0.0}, // LEG FL (near)
  {foot: [0.84, FLOOR_Y + 0.3], last: -0.35, paw: -0.75}, // LEG FR (far, lifted)
  {foot: [-1.08, FLOOR_Y + 0.085], last: -0.35, paw: 0.2}, // LEG HL (near, back)
  {foot: [-0.42, FLOOR_Y + 0.085], last: 0.1, paw: -0.05}, // LEG HR (far, forward)
];

export function runCatStill() {
  const q = new URLSearchParams(location.search);
  const num = (k, d) => (q.has(k) ? +q.get(k) : d);
  return runSim({duration: 2, fps: 60, theme: 'light', hud: {enabled: false}, director: {enabled: false}, watermark: ''}, async ({canvas, capture}) => {
    const st = createStage({canvas, floorY: FLOOR_Y, guides: {centre: [0, 0.2, 0], scale: 1.3}});
    const cat = buildCat();
    st.addBee(cat);
    retint(cat.root);
    const angles = cat.legs.map((L, i) => legAngles(L, REF_FEET[i].foot, REF_FEET[i].last, REF_FEET[i].paw));
    const resize = () => st.resize(innerWidth, innerHeight, capture ? devicePixelRatio || 1 : Math.min(devicePixelRatio || 1, 2));
    resize();
    window.CAT = {st, cat};
    return {
      resize,
      render(t) {
        cat.pose({legAngles: angles, spinT: t});
        cat.root.updateMatrixWorld(true);
        retint(cat.root);
        st.frame({tx: num("tx", -0.2), ty: num("ty", 0.22), tz: 0, az: num("az", 138) * D2R, el: num("el", 12) * D2R, d: num("d", 5.5), fov: 30}, {guides: 0});
        return {};
      },
    };
  });
}
