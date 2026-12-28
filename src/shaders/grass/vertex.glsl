uniform float uTime;
uniform float uGrassAmplitude;

attribute vec3 aGrassColor;

varying vec3 vGrassColor;

void main()
{
    vec4 worldPosition = modelMatrix * instanceMatrix * vec4(position, 1.0);
    float bladeHeight = smoothstep(0.02, 0.38, position.y);
    float wave = sin(uTime * 1.45 + worldPosition.x * 1.8 + worldPosition.z * 1.1);
    float crossWave = cos(uTime * 1.1 + worldPosition.z * 1.6);

    worldPosition.x += wave * uGrassAmplitude * bladeHeight;
    worldPosition.z += crossWave * uGrassAmplitude * 0.35 * bladeHeight;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
    vGrassColor = aGrassColor;
}
