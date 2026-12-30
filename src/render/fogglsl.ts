// Fog for custom shaders that fade out by themselves instead of toward the fog's colour.

/** GLSL: float fogKeep, the share of the light that comes through the fog. Goes on from a line's start with `indent`. */
export const fogKeep = (indent: string) => `float fogKeep = 1.0;
${indent}#if defined(USE_FOG) && defined(FOG_EXP2)
${indent}  fogKeep = exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
${indent}#endif`;
