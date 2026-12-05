# VYRKAL — Arquitetura Definitiva

## 1. Visão Geral

VYRKAL é um simulador profissional de motocicletas off-road. A engine (VYRKAL Engine) é modular e independente do jogo, permitindo reuso em futuros projetos.

## 2. Módulos da Engine

| Módulo | Responsabilidade |
|--------|-----------------|
| Core | Loop principal, gerenciamento de subsistemas, eventos, logging, config |
| Math | Vetores, matrizes, quaternions, transformações, interpolação |
| Physics | Simulação física: Motorcycle Dynamics, colisões, contatos |
| Rendering | Vulkan: pipeline, materiais PBR, iluminação, sombras, partículas |
| Audio | Sistema de áudio 3D, sons de motor, ambiente |
| Animation | Esqueleto articulado do piloto, blending, IK |
| Terrain | Geração/carregamento de terreno, superfícies físicas |
| Input | Abstração de entrada (teclado, mouse, gamepad, toque) |
| Platform | Abstração de OS (arquivos, memória, janelas, threads) |
| Editor | Editor visual integrado (pistas, motos, terrenos, física) |

## 3. Dependências entre Módulos

```
Core
 ├── Math (base)
 ├── Physics (depende de Math)
 ├── Rendering (depende de Math, Platform)
 ├── Audio (depende de Platform)
 ├── Animation (depende de Math, Physics)
 ├── Terrain (depende de Math, Physics)
 ├── Input (depende de Platform)
 └── Editor (depende de todos)
```

## 4. Sistema de Física — Motorcycle Dynamics

O subsistema mais crítico. Opera em passo fixo de 120 Hz.

### Subsistemas:

**Chassis Dynamics**
- Massa total e distribuição
- Centro de massa (CoM)
- Tensor de inércia
- Integração de corpo rígido 3D (semi-implícito Euler ou RK4)

**Suspension Dynamics**
- Modelo mola-amortecedor (spring-damper) por roda
- Compressão, retorno, pré-carga, batentes
- Curso variável (progressive spring rate)

**Tire Dynamics**
- Modelo de Pacejka (Magic Formula) simplificado
- Forças longitudinais (aceleração/frenagem) e laterais (deriva)
- Influência da carga vertical (Fz)
- Limites combinados (friction circle/ellipse)
- Superfície: coeficiente de atrito por tipo de terreno

**Steering Dynamics**
- Geometria de Ackermann simplificada (moto: single track)
- Esterçamento, trail, caster angle
- Auto-alinhamento (self-aligning torque)
- Estabilidade em alta velocidade

**Powertrain Dynamics**
- Curva de torque do motor (RPM × torque)
- Embreagem (fricção)
- Câmbio (engrenagens, tempos de troca)
- Transmissão (relação final)
- Freio motor (engine braking)

**Rider Dynamics**
- Esqueleto articulado (ragdoll simplificado ou IK)
- Distribuição de massa do piloto
- Inclinação corporal (leaning)
- Transferência de peso (weight shifting)
- Equilíbrio dinâmico (contrapeso em curvas)

**Contact Dynamics**
- Detecção de contato pneu-terreno
- Colisões com obstáculos
- Irregularidades do terreno (bumps)
- Interação pneu-superfície (mud, sand, etc.)

### Passo de Simulação

- Fixo: 120 Hz (dt = 1/120 s ≈ 8.33 ms)
- Subsistemas críticos (pneus, suspensão) podem operar a 240 Hz internamente
- Integração: semi-implícito Euler (estável para springs) ou RK4 para chassis

## 5. Terrenos

Superfícies com propriedades físicas:

| Superfície | Coef. Atrito | Resistência Rolamento | Deformação |
|-----------|-------------|---------------------|-----------|
| Terra compactada | 0.7-0.8 | Média | Baixa |
| Areia | 0.4-0.5 | Alta | Alta |
| Cascalho | 0.6-0.7 | Média-Alta | Baixa |
| Lama | 0.3-0.4 | Alta | Alta |
| Asfalto | 0.8-0.9 | Baixa | Nenhuma |
| Pedras | 0.6-0.8 | Alta | Nenhuma |
| Grama | 0.5-0.6 | Média | Média |

Cada superfície modifica: coeficiente de atrito, resistência ao rolamento, deformação, partículas visuais.

## 6. Renderização

- API: Vulkan
- Shaders: GLSL
- Materiais: PBR (metallic-roughness workflow)
- Iluminação: direcional + point/spot, sombras (shadow maps)
- Partículas: poeira, lama, detritos
- Vegetação: instanced rendering
- Escalabilidade: presets de qualidade (Low/Medium/High/Ultra) para PC e Android

## 7. Editor

Ferramentas integradas:
- Editor de pistas (spline-based, heightmap)
- Editor de motocicletas (parâmetros físicos, visual)
- Editor de terrenos (pintura de superfícies, heightmap)
- Editor de materiais (PBR textures)
- Physics Debugger (visualização de forças, suspensão, contatos)
- Testes em tempo real (spawn moto, testar física)

## 8. Multiplataforma

- **Windows:** Vulkan, Win32 API, MSVC
- **Linux:** Vulkan, X11/Wayland, GCC/Clang
- **Android:** Vulkan, NDK, SurfaceView, touch input

Mesmo núcleo de simulação. Camada de plataforma abstrai diferenças.

## 9. Estratégia de Testes Físicos

- Testes unitários para cada subsistema (suspensão, pneus, powertrain)
- Testes de integração (moto completa em cenários conhecidos)
- Validação de estabilidade (moto em repouso não deve cair)
- Benchmarks de performance (120 Hz sustentado)
- Testes de regressão (golden values para cenários padrão)

## 10. Roadmap

### Fase 1 — Infraestrutura (atual)
- Estrutura de repositório
- CMake build system
- Core loop
- Math library
- Platform abstraction (Windows/Linux mínimo)

### Fase 2 — Física Básica
- Chassis (rigid body 3D)
- Suspensão (spring-damper)
- Pneus (Pacejka simplificado)
- Direção
- Contato com terreno plano

### Fase 3 — Primeira Demo
- Moto em ambiente de teste
- Suspensão, pneus, direção, equilíbrio
- Renderização básica (Vulkan ou OpenGL fallback)
- Input (teclado/gamepad)

### Fase 4 — Física Avançada
- Powertrain (motor, câmbio, embreagem)
- Rider dynamics (articulado)
- Terrenos com superfícies
- Colisões com obstáculos

### Fase 5 — Renderização Avançada
- PBR, iluminação, sombras
- Partículas (poeira, lama)
- Vegetação

### Fase 6 — Editor
- Editor de pistas
- Editor de motos
- Physics debugger

### Fase 7 — Android
- NDK build
- Touch input
- Otimização mobile

### Fase 8 — Conteúdo e Polish
- Múltiplas motos
- Múltiplos terrenos
- Audio
- UI/UX

## 11. Riscos Técnicos

| Risco | Mitigação |
|-------|-----------|
| Física instável | Passo fixo, integração semi-implícita, testes extensivos |
| Performance em Android | LOD, simplificação de física em mobile, profiling |
| Complexidade do Vulkan | Começar com renderização básica, evoluir gradualmente |
| Rider dynamics complexo | Começar com massa concentrada, evoluir para articulado |
| Terreno irregular | Heightmap + detecção de contato robusta |

## 12. Critérios de Aprovação por Etapa

- **Fase 1:** Build compila em Windows e Linux. Core loop roda a 60 FPS.
- **Fase 2:** Moto em repouso não cai. Suspensão responde a impactos. Pneus geram forças.
- **Fase 3:** Demo jogável com moto em ambiente de teste. Física estável.
- **Fase 4:** Powertrain funcional. Rider afeta equilíbrio. Terrenos variados.
- **Fase 5:** Renderização PBR. Partículas visíveis.
- **Fase 6:** Editor funcional. Physics debugger operacional.
- **Fase 7:** Build APK. Roda em Android a 30+ FPS.
- **Fase 8:** Jogo completo, estável, polido.
