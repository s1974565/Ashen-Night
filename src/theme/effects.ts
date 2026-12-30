// sRGB strings for unit palettes, effects, calls and story cues.
// Within each hue family the shades run from dark to light. The numbers are stable shade names.
import { hudPigments, channels, hex, hexFromRgb, rgba } from './color.ts';
import * as swatch from './materials.ts';

export const amber534 = hex(0.533572, 0.107257, 69.697), amber568 = hex(0.567681, 0.097432, 80.9);
export const amber606 = hex(0.606204, 0.117153, 78.139), amber658 = hex(0.655367, 0.098631, 80.511);
export const amber671 = hex(0.670876, 0.135439, 70.794), amber673 = hexFromRgb(swatch.amber673);
export const amber758 = hex(0.757808, 0.164161, 69.201), amber780 = hex(0.780013, 0.164198, 71.768);
export const amber816 = hex(...hudPigments.furnace), amber817 = hex(0.81679, 0.139762, 67.03);
export const amber818 = hex(0.816896, 0.139133, 66.783), amber821 = hex(0.82083, 0.137024, 67.386);
export const amber822 = hexFromRgb(swatch.amber822), amber824 = hex(0.82446, 0.136908, 68.761);
export const amber830 = hex(0.830254, 0.147121, 74.706), amber846 = hex(0.846427, 0.169333, 84.902);
export const amber849 = hex(0.849227, 0.121309, 71.54), amber850 = hex(0.850342, 0.114906, 68.951);
export const amber854 = hexFromRgb(swatch.amber854), amber861 = hex(0.861144, 0.130742, 79.282);
export const amber865 = hex(0.865335, 0.11615, 75.554), amber869 = hexFromRgb(swatch.amber869);
export const amber870 = hexFromRgb(swatch.amber870), amber878 = hex(0.877621, 0.125488, 82.879);
export const amber883 = hex(0.883237, 0.102324, 76.767), amber884 = hex(0.883561, 0.100442, 76.071);
export const amber885 = hex(0.884225, 0.096673, 74.582), amber894 = hex(0.893601, 0.088328, 74.58);
export const amber900 = hex(0.899569, 0.099914, 82.168), amber901 = hex(0.900554, 0.106418, 84.685);
export const amber904 = hexFromRgb(swatch.amber904), amber918 = hex(0.917817, 0.087921, 84.898);

export const blue494 = hex(0.494467, 0.273939, 270.152), blue502 = hex(0.501719, 0.123018, 248.711);
export const blue611 = hex(0.611457, 0.153823, 251.739), blue634 = hex(0.634064, 0.149836, 248.538);
export const blue722 = hex(0.722341, 0.12585, 252.781), blue723 = hex(0.722382, 0.147162, 254.019);
export const blue748 = hex(0.748003, 0.128985, 270.845), blue751 = hex(0.75089, 0.131213, 252.946);
export const blue797 = hex(0.797163, 0.109493, 245.556), blue806 = hex(0.805554, 0.100856, 251.732);
export const blue813 = hex(0.813139, 0.094313, 257.967);

export const brick291 = hex(0.291267, 0.032459, 37.393), brick326 = hex(0.326154, 0.05392, 37.187);
export const brick348 = hex(0.348078, 0.073181, 33.06), brick380 = hex(0.379733, 0.064535, 41.87);
export const brick382 = hex(0.38218, 0.051177, 44.397), brick389 = hex(0.388557, 0.054259, 36.257);
export const brick404 = hex(0.40397, 0.073952, 41.065), brick442 = hex(0.44171, 0.082169, 29.009);
export const brick444 = hex(0.443575, 0.069697, 42.012), brick452 = hex(0.451513, 0.048428, 33.711);
export const brick453 = hex(0.452271, 0.076309, 37.878);

export const clay190 = hex(0.190286, 0.028249, 50.525), clay254 = hex(0.25399, 0.017248, 42.915);
export const clay255 = hex(0.25531, 0.008229, 59.288), clay261 = hex(0.260791, 0.022177, 63.601);
export const clay269 = hex(0.26892, 0.009316, 53.083), clay273 = hex(0.273384, 0.008351, 43.14);
export const clay275 = hexFromRgb(swatch.clay275), clay276 = hex(0.275998, 0.008069, 59.33);
export const clay281 = hex(0.280746, 0.026323, 58.995), clay283 = hex(0.282714, 0.009666, 39.333);
export const clay289 = hex(0.289348, 0.009141, 53.122), clay301 = hex(0.301215, 0.027801, 47.777);
export const clay307 = hex(0.307159, 0.023368, 44.368), clay310 = hex(0.310201, 0.011206, 55.937);
export const clay315 = hex(0.31497, 0.013393, 57.768), clay316 = hex(0.315794, 0.015617, 59.038);
export const clay318 = hex(0.318425, 0.017012, 48.164), clay320 = hex(0.319918, 0.017557, 40.987);
export const clay322 = hex(0.32208, 0.011098, 55.96), clay324 = hex(0.32368, 0.015521, 59.06);
export const clay325 = hex(0.324923, 0.009975, 61.139), clay327 = hex(0.326624, 0.023781, 26.644);
export const clay329 = hex(0.328743, 0.016593, 55.737), clay330 = hex(0.328852, 0.009945, 61.146);
export const clay333 = hex(0.332769, 0.009915, 61.152), clay337 = hex(0.336674, 0.009886, 61.158);
export const clay338 = hex(0.336862, 0.015509, 50.91), clay341 = hex(0.340569, 0.009858, 61.164);
export const clay348 = hex(0.348325, 0.009802, 61.175), clay356 = hex(0.355575, 0.01733, 60.077);
export const clay363 = hexFromRgb(swatch.clay363), clay364 = hex(0.363912, 0.024964, 41.561);
export const clay368 = hex(0.367531, 0.009671, 61.201), clay369 = hex(0.369172, 0.022221, 44.474);
export const clay371 = hex(0.371161, 0.016085, 55.837), clay383 = hex(0.382564, 0.022455, 53.449);
export const clay386 = hexFromRgb(swatch.clay386), clay387 = hex(0.386498, 0.011523, 34.301);
export const clay388 = hex(0.387932, 0.013818, 63.033), clay393 = hex(0.39274, 0.014783, 59.211);
export const clay423 = hex(0.422514, 0.027113, 53.79), clay428 = hex(0.427645, 0.024831, 57.539);
export const clay429 = hex(0.428152, 0.029097, 37.34), clay436 = hex(0.436129, 0.013422, 63.101);
export const clay439 = hex(0.438592, 0.01851, 60.974), clay450 = hex(0.450321, 0.010187, 56.122);
export const clay454 = hex(0.454326, 0.014723, 43.127), clay582 = hex(0.581984, 0.024962, 62.928);
export const clay718 = hex(0.718238, 0.025528, 63.349);

export const cyan804 = hex(0.803538, 0.13764, 210.368), cyan865 = hex(0.864783, 0.121491, 210.46);

export const denim420 = hex(0.420007, 0.055806, 246.63), denim460 = hexFromRgb(swatch.denim460);
export const denim580 = hex(0.579747, 0.032581, 259.563), denim595 = hex(0.595152, 0.034726, 248.41);
export const denim642 = hex(0.642314, 0.032208, 248.328), denim770 = hex(0.769796, 0.042271, 267.013);
export const denim838 = hex(0.837712, 0.081187, 257.716), denim893 = hexFromRgb(swatch.denim893);
export const denim904 = hex(0.903778, 0.046392, 262.522), denim908 = hex(0.907777, 0.044755, 258.763);
export const denim912 = hexFromRgb(swatch.denim912);

export const flame307 = hex(0.306788, 0.09055, 33.337), flame314 = hex(0.313985, 0.101855, 33.363);
export const flame451 = hex(0.450704, 0.12089, 32.505), flame479 = hex(0.479133, 0.118586, 35.211);
export const flame480 = hex(0.479812, 0.132505, 32.627), flame486 = hexFromRgb(swatch.flame486);
export const flame487 = hex(0.485856, 0.132769, 33.487), flame533 = hex(0.533045, 0.183941, 31.625);
export const flame537 = hex(0.536334, 0.162189, 36.463), tuskRed = hex(0.540572, 0.176866, 31.107);
export const flame570 = hex(0.570006, 0.173793, 37.418), flame616 = hex(0.615546, 0.119014, 40.85);
export const flame629 = hex(0.629033, 0.188091, 39.334), flame642 = hex(0.64173, 0.17557, 43.342);
export const flame652 = hex(0.651625, 0.235882, 32.652), flame653 = hex(0.65169, 0.235749, 32.498);
export const flame665 = hex(0.665279, 0.224476, 35.13), flame666 = hex(0.665353, 0.224297, 34.95);
export const flame667 = hex(0.66552, 0.223906, 34.549), flame668 = hex(0.665817, 0.223238, 33.841);
export const flame669 = hex(0.666447, 0.221951, 32.369), flame673 = hex(0.672756, 0.216309, 32.595);
export const flame682 = hex(0.681893, 0.212093, 38.845), flame683 = hex(0.68204, 0.211658, 38.478);
export const flame684 = hex(0.682122, 0.211419, 38.273), flame685 = hexFromRgb(swatch.flame685);
export const flame686 = hex(0.682303, 0.210902, 37.82), flame687 = hex(0.682404, 0.210624, 37.572);
export const flame689 = hexFromRgb(swatch.flame689), flame690 = hex(0.682742, 0.209719, 36.739);
export const flame691 = hexFromRgb(swatch.flame691), flame693 = hex(0.683765, 0.207291, 34.271);
export const flame695 = hex(0.684506, 0.205798, 32.532), flame697 = hex(0.694569, 0.20151, 39.603);
export const flame702 = hex(0.701591, 0.198662, 43.031), flame703 = hex(0.701673, 0.198364, 42.817);
export const flame704 = hex(0.701808, 0.197887, 42.469), flame705 = hexFromRgb(swatch.flame705);
export const flame706 = hex(0.701956, 0.197374, 42.089), flame707 = hexFromRgb(swatch.flame707);
export const flame708 = hex(0.702417, 0.195847, 40.911), flame725 = hexFromRgb(swatch.flame725);
export const flame726 = hex(0.725561, 0.179085, 43.866), flame753 = hex(0.752822, 0.156207, 43.03);
export const flame754 = hex(0.753081, 0.155416, 42.345), flame782 = hex(0.782056, 0.133864, 43.037);
export const flame810 = hex(0.810323, 0.111463, 39.787);

export const gold661 = hex(0.660779, 0.090275, 89.861), gold684 = hex(0.68391, 0.125945, 89.691);
export const gold806 = hex(0.805997, 0.16392, 88.321), gold880 = hex(0.879665, 0.155411, 90.059);
export const gold885 = hex(0.884625, 0.132507, 86.728), gold886 = hex(0.885528, 0.157043, 91.66);
export const gold909 = hex(0.909261, 0.164708, 97.627), gold910 = hexFromRgb(swatch.gold910);

export const black = hexFromRgb(swatch.black), gray121 = hex(0.121013, 0.003858, 245.473);
export const gray128 = hex(0.12814, 0.005594, 262.001), gray146 = hex(0.145735, 0.004278, 285.857);
export const gray147 = hex(0.146896, 0.004129, 49.25), gray152 = hex(0.151681, 0.00406, 48.377);
export const gray183 = hex(0.183088, 0.00404, 285.994), gray216 = hex(0.216115, 0.006126, 56.043);
export const gray218 = hex(0.217787, 0, 0), gray226 = hex(0.225778, 0.002466, 247.935);
export const gray229 = hex(0.229091, 0.006035, 56.071), gray250 = hex(0.24968, 0.005835, 236.779);
export const gray256 = hex(0.255665, 0.007134, 48.427), gray272 = hexFromRgb(swatch.gray272);
export const gray276 = hex(0.276349, 0.006991, 48.455), gray279 = hex(0.279328, 0.005737, 56.15);
export const gray280 = hex(0.28044, 0.006964, 48.46), gray294 = hex(0.29298, 0.006142, 34.297);
export const gray296 = hex(0.295925, 0.004609, 247.983), gray336 = hex(0.335943, 0.007678, 59.42);
export const gray342 = hex(0.341999, 0.004442, 67.678), gray347 = hex(0.346564, 0.006637, 67.606);
export const gray351 = hex(0.349753, 0.004417, 67.682), gray400 = hex(0.399821, 0.006406, 67.643);
export const gray440 = hex(0.440122, 0.00756, 75.339), gray443 = hex(0.442812, 0.006945, 84.584);
export const gray467 = hex(0.466937, 0.003174, 106.522), gray474 = hex(0.474118, 0.003162, 106.52);
export const gray527 = hex(0.525737, 0.007238, 75.362), gray536 = hex(0.534967, 0.004784, 157.082);
export const gray538 = hex(0.537709, 0.006334, 211.038), gray579 = hex(0.578879, 0.003009, 106.493);
export const gray645 = hex(0.644665, 0.007587, 247.944), gray710 = hex(0.709763, 0.004896, 78.291);
export const gray742 = hex(0.740814, 0.006582, 137.778), gray895 = hex(0.895331, 0.005984, 239.828);
export const white = hexFromRgb(swatch.white);

export const green839 = hex(0.838728, 0.197344, 153.925), green879 = hex(0.879161, 0.250025, 144.223);
export const green881 = hex(0.880864, 0.225948, 149.507), green890 = hex(0.890172, 0.196152, 152.917);

export const iris931 = hexFromRgb(swatch.iris931);

export const khaki403 = hex(0.402205, 0.037793, 107.985), khaki415 = hex(0.415075, 0.04425, 116.609);
export const khaki418 = hex(0.417844, 0.044492, 118.206), khaki448 = hex(0.448388, 0.04839, 102.012);
export const khaki482 = hex(0.481836, 0.038584, 115.254);

export const lilac374 = hex(0.374123, 0.036034, 330.003), lilac826 = hex(0.826005, 0.074805, 302.348);

export const lime819 = hex(0.819016, 0.20855, 126.086), lime822 = hex(...hudPigments.side);
export const lime840 = hex(0.839783, 0.185572, 127.648), lime933 = hex(0.933207, 0.185783, 126.775);
export const lime944 = hex(0.943757, 0.179144, 122.243), lime957 = hex(0.956814, 0.129991, 121.959);

export const mauve245 = hex(0.245, 0.008202, 334.431), mauve259 = hex(0.259024, 0.022113, 329.496);
export const mauve277 = hex(0.27681, 0.011365, 338.072), mauve282 = hex(0.281543, 0.016466, 352.215);
export const mauve291 = hex(0.291246, 0.018423, 349.216), mauve317 = hex(0.316757, 0.020118, 346.73);
export const mauve322 = hex(0.322461, 0.03107, 326.268), mauve327 = hex(0.326587, 0.022997, 341.018);
export const mauve334 = hex(0.33422, 0.011849, 0.848), mauve337 = hex(0.336072, 0.014414, 349.262);
export const mauve351 = hex(0.350921, 0.031938, 12.784), mauve361 = hex(0.361101, 0.017072, 341.274);
export const mauve367 = hex(0.367157, 0.023401, 1.61), mauve514 = hex(0.513887, 0.014044, 351.383);

export const mint816 = hex(0.815755, 0.141046, 178.745), mint840 = hex(0.84006, 0.103987, 177.628);

export const mist452 = hex(0.452453, 0.048338, 238.431), mist836 = hex(0.836152, 0.052306, 232.259);
export const mist855 = hex(0.855021, 0.039087, 236.141), mist857 = hexFromRgb(swatch.mist857);
export const mist858 = hex(0.857955, 0.063345, 234.067), mist862 = hex(0.861957, 0.073965, 243.243);
export const mist865 = hex(0.865217, 0.078841, 234.049), mist887 = hex(0.886568, 0.078443, 221.988);
export const mist888 = hex(0.88721, 0.071276, 227.528), mist904 = hex(0.90422, 0.072498, 217.039);
export const mist905 = hex(0.904987, 0.058626, 228.735), mist933 = hex(0.93314, 0.050328, 216.826);
export const mist942 = hex(0.942138, 0.032475, 235.178);

export const moss358 = hex(0.357976, 0.011488, 134.988), moss412 = hex(0.411622, 0.025599, 107.473);
export const moss420 = hex(0.419778, 0.017445, 128.932), moss430 = hex(0.429927, 0.021822, 124.457);
export const moss479 = hex(0.47856, 0.027523, 123.254), moss492 = hex(0.491621, 0.025358, 130.313);
export const moss636 = hex(0.635988, 0.011939, 118.157), moss755 = hex(0.754886, 0.011231, 106.666);

export const orange439 = hex(0.43857, 0.096145, 46.965), orange725 = hexFromRgb(swatch.orange725);
export const orange726 = hex(0.723977, 0.185251, 47.999), orange727 = hex(0.724076, 0.184826, 47.739);
export const orange728 = hex(0.724291, 0.183922, 47.174), orange729 = hexFromRgb(swatch.orange729);
export const orange734 = hex(0.73363, 0.177614, 48.42), orange748 = hex(0.748087, 0.17602, 55.473);
export const orange749 = hex(0.748658, 0.173028, 53.987), orange750 = hex(0.749148, 0.170603, 52.706);
export const orange751 = hex(0.749285, 0.169949, 52.347), orange752 = hexFromRgb(swatch.orange752);
export const orange753 = hex(0.750991, 0.162597, 47.863), orange754 = hex(...hudPigments.screen);
export const orange755 = hex(0.751311, 0.167275, 51.673), orange777 = hex(0.777213, 0.152625, 56.129);
export const orange778 = hex(0.777511, 0.151175, 55.353), orange779 = hex(0.777767, 0.15815, 59.605);
export const orange780 = hexFromRgb(swatch.orange780), orange786 = hex(0.7862, 0.140504, 52.692);
export const orange787 = hexFromRgb(swatch.orange787), orange788 = hex(0.788005, 0.147114, 58.192);
export const orange790 = hex(0.789858, 0.138437, 53.311), orange803 = hex(0.803392, 0.146148, 64.595);
export const orange804 = hex(0.803704, 0.135221, 58.724), orange814 = hex(0.814326, 0.133667, 62.924);
export const orange818 = hexFromRgb(swatch.orange818), orange820 = hexFromRgb(swatch.orange820);
export const orange822 = hex(0.821998, 0.13035, 64.578), orange827 = hexFromRgb(swatch.orange827);
export const orange831 = hex(0.831039, 0.105277, 51.192), orange838 = hex(0.838237, 0.103747, 54.863);

export const pink497 = hex(0.496631, 0.165378, 2.5), pink687 = hex(0.687434, 0.214933, 4.458);
export const pink780 = hex(0.779892, 0.140391, 359.747), pink839 = hex(0.839016, 0.096513, 359.578);

export const red315 = hex(0.314879, 0.100329, 29.033), red320 = hex(0.320279, 0.101293, 28.307);
export const red380 = hex(0.379789, 0.097934, 30.703), red436 = hex(0.436178, 0.086397, 19.27);
export const red455 = hexFromRgb(swatch.red455), red565 = hex(0.564679, 0.227299, 27.665);
export const red642 = hex(0.641549, 0.244573, 30.151), red644 = hexFromRgb(swatch.red644), red645 = hexFromRgb(swatch.red645);
export const red654 = hex(0.652984, 0.233494, 29.564), red660 = hex(0.659748, 0.226685, 26.029);
export const red674 = hex(0.674291, 0.213773, 29.132), red715 = hex(0.715077, 0.178475, 27.969);

export const rose271 = hex(0.271355, 0.033637, 346.722), rose314 = hex(0.313672, 0.034039, 1.364);
export const rose329 = hex(0.32907, 0.049612, 0.024), rose343 = hex(0.342935, 0.039776, 359.359);
export const rose386 = hex(0.385837, 0.045683, 19.362), rose438 = hex(0.437086, 0.036619, 340.284);
export const rose910 = hex(0.910418, 0.05123, 356.633);

export const sage331 = hex(0.330773, 0.040389, 131.548), sage353 = hex(0.353079, 0.040474, 133.007);
export const sage425 = hex(0.425255, 0.045563, 132.457), sage433 = hex(0.433262, 0.046661, 122.363);
export const sage541 = hex(0.541022, 0.067307, 124.851), sage975 = hex(0.974607, 0.073069, 120.938);

export const sand360 = hex(0.360377, 0.046547, 77.048), sand364 = hex(0.363757, 0.050806, 74.32);
export const sand417 = hex(0.417195, 0.054436, 84.872), sand424 = hex(0.424185, 0.057774, 77.064);
export const sand430 = hex(0.430477, 0.063108, 88.738), sand458 = hex(0.457502, 0.075026, 85.882);
export const sand474 = hex(0.474024, 0.058547, 87.343), sand476 = hex(0.475897, 0.07822, 89.302);
export const sand493 = hex(0.49299, 0.066422, 76.018), sand511 = hex(0.510557, 0.043092, 81.143);
export const sand515 = hex(0.515359, 0.070583, 79.899), sand528 = hex(0.527661, 0.073821, 92.632);
export const sand558 = hex(0.558481, 0.079747, 81.004), sand639 = hex(0.63894, 0.051557, 85.648);
export const sand667 = hex(0.667182, 0.076883, 88.124), sand768 = hex(0.767677, 0.041927, 79.387);
export const sand770 = hex(0.770261, 0.062179, 89.384), sand780 = hex(0.780086, 0.042417, 74.338);
export const sand790 = hex(0.790109, 0.035323, 75.901), sand902 = hex(0.902358, 0.083817, 76.349);
export const sand921 = hex(0.920828, 0.033962, 94.068), sand923 = hex(0.923178, 0.080553, 84.32);
export const sand925 = hexFromRgb(swatch.sand925), sand933 = hex(0.932508, 0.074379, 85.986);
export const sand936 = hex(0.935828, 0.056582, 78.263), sand957 = hexFromRgb(swatch.sand957);
export const sand958 = hexFromRgb(swatch.sand958), sand961 = hex(0.960742, 0.035453, 79.686);
export const sand963 = hex(0.963214, 0.043992, 88.528), sand965 = hex(0.964629, 0.036818, 84.587);
export const sand966 = hex(0.964708, 0.047285, 91.321), sand968 = hex(0.967543, 0.032824, 83.713);
export const sand969 = hex(0.969489, 0.03359, 86.305);

export const sea467 = hex(0.466614, 0.033173, 193.299), sea874 = hex(0.873551, 0.062073, 211.56);

export const sky723 = hex(0.723157, 0.159969, 240.469), sky747 = hex(0.74709, 0.146328, 239.339);
export const sky806 = hex(0.805781, 0.107121, 242.293), sky821 = hex(0.821025, 0.085848, 238.158);
export const sky823 = hex(0.823138, 0.103495, 235.405), sky825 = hex(...hudPigments.player);
export const sky831 = hex(0.831021, 0.093565, 240.711);

export const slate121 = hex(0.121177, 0.011782, 258.703), slate127 = hex(0.12713, 0.008827, 253.655);
export const slate163 = hex(0.1629, 0.011679, 260.613), slate181 = hex(0.181013, 0.018346, 259.681);
export const slate207 = hex(0.207332, 0.020195, 258.339), slate237 = hex(0.237347, 0.011318, 254.056);
export const slate241 = hex(0.24113, 0.009691, 248.229), slate250 = hex(0.249082, 0.015961, 252.426);
export const slate253 = hex(0.252791, 0.014341, 248.394), slate294 = hex(0.293585, 0.027003, 266.652);
export const slate295 = hex(0.293987, 0.013009, 272.931), slate423 = hex(0.421757, 0.025228, 248.425);
export const slate435 = hex(0.435372, 0.012549, 248.116), slate444 = hex(0.444076, 0.022852, 248.341);
export const slate445 = hex(0.444095, 0.019499, 245.41), slate449 = hex(0.448968, 0.030378, 255.68);
export const slate467 = hex(0.46676, 0.017378, 264.393), slate469 = hex(0.468538, 0.026631, 248.395);
export const slate490 = hex(0.489691, 0.026708, 269.134), slate511 = hex(0.511466, 0.024075, 248.297);
export const slate564 = hex(0.563953, 0.018399, 245.274), slate603 = hex(0.602604, 0.015428, 248.084);
export const slate682 = hex(0.681974, 0.024209, 254.448), slate748 = hex(0.74787, 0.010966, 247.974);
export const slate754 = hex(0.753974, 0.016932, 253.934), slate801 = hex(0.800621, 0.015127, 264.483);
export const slate834 = hex(0.833806, 0.030882, 246.648), slate842 = hex(0.84223, 0.020631, 257.479);
export const slate847 = hex(0.846674, 0.008213, 253.862), slate850 = hex(0.849911, 0.012369, 259.824);
export const slate886 = hex(0.885965, 0.015696, 257.201), slate935 = hexFromRgb(swatch.slate935);
export const slate958 = hex(...hudPigments.you);

export const smoke204 = hex(0.204066, 0.011902, 292.958);

export const steel165 = hex(0.165467, 0.009015, 240.539), steel275 = hex(0.274996, 0.021983, 226.323);
export const steel337 = hex(0.337463, 0.009813, 241.952), steel341 = hex(0.340449, 0.010769, 236.908);
export const steel390 = hex(0.389638, 0.012526, 238.832), steel438 = hex(0.437792, 0.012182, 238.766);
export const steel439 = hex(0.438653, 0.011274, 243.048), steel496 = hex(0.495927, 0.016621, 231.497);
export const steel548 = hex(0.547437, 0.010557, 232.508), steel549 = hex(0.549043, 0.018214, 239.35);
export const steel566 = hex(0.566227, 0.018081, 239.331), steel584 = hex(0.583378, 0.00858, 241.756);
export const steel592 = hex(0.59212, 0.014326, 244.39), steel596 = hex(0.59579, 0.008509, 228.941);
export const steel653 = hex(0.652653, 0.008324, 228.92), steel807 = hex(0.807485, 0.012429, 223.558);
export const steel848 = hex(0.847556, 0.031128, 242.059), steel868 = hex(0.868488, 0.020553, 238.704);
export const steel884 = hex(0.883855, 0.028887, 238.278), steel897 = hex(0.896972, 0.022837, 233.384);
export const steel904 = hex(0.904407, 0.023776, 240.107), steel910 = hex(0.909881, 0.021929, 235.012);
export const steel955 = hex(0.95502, 0.026657, 230.344), steel974 = hex(0.973677, 0.014172, 238.005);

export const stone244 = hex(0.244263, 0.008005, 84.592), stone288 = hex(0.287887, 0.009256, 67.447);
export const stone313 = hex(0.313399, 0.027127, 71.25), stone316 = hex(0.316404, 0.024934, 71.817);
export const stone326 = hexFromRgb(swatch.stone326), stone327 = hexFromRgb(swatch.stone327);
export const stone343 = hex(0.342891, 0.016712, 82.314), stone348 = hex(0.347631, 0.026883, 95.718);
export const stone366 = hex(0.366172, 0.020784, 70.053), stone375 = hex(0.374506, 0.012146, 72.455);
export const stone378 = hex(0.378098, 0.024002, 72.069), stone390 = hex(0.390039, 0.015485, 75.157);
export const stone392 = hex(0.391383, 0.014988, 67.366), stone394 = hex(0.393692, 0.010706, 67.509);
export const stone397 = hex(0.397419, 0.021615, 81.181), stone411 = hex(0.411026, 0.01116, 78.2);
export const stone413 = hex(0.41234, 0.010584, 67.528), stone416 = hex(0.415998, 0.021041, 67.194);
export const stone429 = hex(0.429218, 0.016736, 67.357), stone444 = hex(0.444417, 0.009597, 73.639);
export const stone452 = hex(0.451521, 0.019793, 70.23), stone457 = hex(0.45685, 0.028901, 83.289);
export const stone476 = hex(0.475636, 0.010212, 84.591), stone498 = hex(0.498304, 0.018146, 67.391);
export const stone506 = hex(0.506283, 0.014556, 75.253), stone508 = hex(0.508466, 0.024931, 76.318);
export const stone512 = hex(0.511734, 0.01195, 81.778), stone516 = hex(0.515546, 0.010568, 78.235);
export const stone517 = hex(0.516531, 0.015793, 78.18), stone519 = hex(0.519052, 0.010551, 78.235);
export const stone525 = hex(0.525447, 0.013261, 84.593), stone557 = hex(0.556319, 0.018098, 73.54);
export const stone558 = hex(0.556348, 0.014473, 86.869), stone560 = hexFromRgb(swatch.stone560);
export const stone561 = hex(0.560489, 0.02086, 86.173), stone569 = hex(0.568762, 0.014154, 75.283);
export const stone576 = hex(0.575771, 0.019987, 92.81), stone579 = hex(0.579127, 0.015388, 93.09);
export const stone608 = hex(0.607392, 0.009626, 84.585), stone620 = hex(0.620496, 0.018852, 76.024);
export const stone623 = hex(0.622324, 0.016392, 80.677), stone624 = hex(0.62359, 0.012318, 89.773);
export const stone626 = hex(0.625638, 0.011953, 76.554), stone627 = hex(0.625682, 0.028221, 94.898);
export const stone633 = hex(0.633034, 0.015068, 93.067), stone668 = hex(0.668013, 0.013063, 101.591);
export const stone713 = hex(0.712565, 0.014056, 71.271), stone716 = hex(0.715957, 0.031249, 98.636);
export const stone724 = hex(0.723912, 0.014358, 97.517), stone727 = hex(0.725879, 0.009217, 84.58);
export const stone762 = hex(0.761844, 0.017441, 70.474), stone767 = hex(0.765962, 0.018586, 81.319);
export const stone963 = hex(0.962722, 0.0267, 69.299), stone970 = hex(0.970474, 0.028825, 82.599);

export const umber322 = hex(0.321544, 0.055887, 49.203), umber337 = hex(0.336965, 0.043318, 45.587);
export const umber349 = hex(0.349268, 0.04566, 48.173), umber353 = hex(0.353477, 0.045374, 54.912);
export const umber361 = hex(0.36125, 0.034412, 66.376), umber362 = hexFromRgb(swatch.umber362);
export const umber382 = hex(0.381123, 0.054631, 51.163), umber392 = hex(0.391504, 0.059261, 62.678);
export const umber404 = hex(0.404318, 0.049522, 63.309), umber410 = hexFromRgb(swatch.umber410);
export const umber411 = hex(0.410364, 0.039473, 63.365), umber414 = hex(0.412734, 0.041458, 60.58);
export const umber422 = hex(0.421579, 0.036443, 68.184), umber433 = hex(0.432651, 0.03214, 53.928);
export const umber434 = hex(0.433364, 0.063623, 49.871), umber435 = hex(0.435118, 0.073633, 72.206);
export const umber438 = hexFromRgb(swatch.umber438), umber443 = hex(0.443113, 0.076929, 66.052);
export const umber468 = hex(0.468296, 0.038347, 63.664), umber470 = hex(0.470396, 0.035441, 55.372);
export const umber480 = hex(0.479277, 0.035459, 68.425), umber482 = hex(0.479868, 0.038529, 69.659);
export const umber616 = hex(0.61577, 0.07365, 54.306), umber766 = hex(0.765624, 0.064304, 65.039);
export const umber874 = hex(0.873974, 0.081883, 58.633), umber906 = hex(0.905804, 0.076154, 73.674);
export const umber909 = hex(0.909043, 0.054264, 53.436);

export const violet822 = hex(0.821695, 0.099856, 295.099);

export const yellow529 = hex(0.529122, 0.08649, 110.654), yellow551 = hex(0.550637, 0.108886, 118.261);
export const yellow623 = hex(0.623281, 0.088672, 110.247), yellow881 = hex(0.880741, 0.186355, 104.948);

// Canvas uses these channel strings with opacity that varies during the frame.
export const backdrop = {
  rim: rgba(0.753947, 0.162077, 49.413, 0.28),
  stars: channels(0.925033, 0.035699, 268.291).join(','),
  moon: channels(0.794479, 0.04184, 254.077).join(','),
  crater: rgba(0.300605, 0.0234, 264.131, 0.08),
  shadow: channels(0.138451, 0.012652, 256.947).join(','),
  stationGlow: channels(0.914507, 0.108857, 89.896).join(','),
  station: rgba(0.929541, 0.09215, 90.648, 0.95),
  streak: rgba(0.945034, 0.074462, 91.541, 0.9),
  blast: channels(0.805454, 0.144251, 64.534).join(','),
  flash: channels(0.957045, 0.054301, 89.913).join(','),
  fire: channels(0.707563, 0.193044, 42.604).join(','),
  ember: channels(0.865335, 0.11615, 75.554).join(','),
  smoke: channels(0.194456, 0.005056, 325.77).join(','),
  haze: channels(0.72206, 0.182881, 44.676).join(','),
  beam: channels(0.861075, 0.073155, 245.618).join(','),
  visor: channels(0.855385, 0.092279, 227.657).join(','),
  ash: channels(0.806908, 0.017905, 67.57).join(','),
};

export const texture = {
  opaque: rgba(1, 0, 0, 1),
  soft: rgba(1, 0, 0, 0.55),
  clear: rgba(1, 0, 0, 0),
  tread: rgba(0.129534, 0.003525, 69.834, 0.55),
  chevron: rgba(0, 0, 0, 0.75),
  mask: channels(0, 0, 0).join(','),
};
