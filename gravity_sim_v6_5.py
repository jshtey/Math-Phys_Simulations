
"""
Gravity Simulation V6.5 Fixed

Changes from V4
---------------
• Starts with no bodies.
• Visible Reset button during the simulation.
• Camera follows the largest-mass body.
• Zoom stays fixed unless the user changes it.
• Zoom slider in both editor and simulation.
• Bodies remain clickable and draggable in the editor.
• One-click gallery of exotic periodic three-body orbits.
• Untouched gallery systems use precomputed, seamless orbit playback.
• Editing physics switches a preset back to live gravity.
• One global body-size scale changes every circle without affecting physics.

Install:
    py -m pip install pygame-ce

Run:
    py gravity_sim_v6_5_fixed.py

EDITOR
    Left-click body       select it
    Left-drag body        change its initial position
    Right-drag background pan
    Mouse wheel           zoom
    Slider                zoom
    Preset buttons        add bodies

SIMULATION
    Reset button / R      restart from initial conditions
    Editor button / E     return to editor
    Space                 pause/resume
    T                     toggle trails
    + / -                 change time speed
    Mouse wheel / slider  zoom
    Camera follows the largest-mass body at fixed zoom
"""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field
import math
import random
import sys

import pygame
from pygame.math import Vector2


# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

WIDTH, HEIGHT = 1280, 860
FPS = 60

BACKGROUND = (8, 10, 20)
PANEL = (18, 22, 38)
PANEL_2 = (28, 34, 56)
PANEL_3 = (40, 48, 76)
BORDER = (76, 88, 122)
TEXT = (235, 238, 247)
MUTED = (164, 175, 200)
ACCENT = (95, 165, 255)
DANGER = (245, 105, 110)
GRID = (25, 31, 50)
GRID_MAJOR = (35, 43, 68)

EARTH_MASS_IN_SOLAR_MASSES = 3.003e-6
G = 4.0 * math.pi**2
SOFTENING = 1.0e-5
TRAIL_LENGTH = 1800

EDITOR_CANVAS = pygame.Rect(20, 105, 825, 725)
INSPECTOR = pygame.Rect(860, 105, 400, 725)

MIN_ZOOM = 2.0
MAX_ZOOM = 900.0
DEFAULT_ZOOM = 90.0

BODY_COLORS = [
    (80, 155, 255),
    (195, 200, 210),
    (230, 105, 70),
    (220, 180, 125),
    (255, 210, 80),
    (175, 125, 255),
    (90, 225, 180),
    (255, 125, 180),
    (240, 225, 105),
    (100, 210, 245),
]

# mass in Earth masses, suggested orbital radius in AU, draw radius, color
PRESETS = {
    "Earth": (1.0, 1.0, 6, BODY_COLORS[0]),
    "Moon": (0.0123, 0.00257, 4, BODY_COLORS[1]),
    "Mars": (0.1074, 1.524, 5, BODY_COLORS[2]),
    "Jupiter": (317.8, 5.203, 10, BODY_COLORS[3]),
    "Sun": (332_946.0, 0.0, 14, BODY_COLORS[4]),
    "Custom": (1.0, 2.0, 6, BODY_COLORS[5]),
}


SYSTEM_INFO = [
    (
        "figure8",
        "Three-Sun Figure Eight",
        "STABLE",
        "The classic choreography: all three Suns share one figure-eight.",
    ),
    (
        "moth1",
        "Moth I",
        "STABLE",
        "A broad winged weave with three equal Suns and zero net momentum.",
    ),
    (
        "moth2",
        "Moth II",
        "STABLE",
        "A longer, denser moth-family orbit with repeated interlocking loops.",
    ),
    (
        "butterfly3",
        "Butterfly III",
        "STABLE",
        "A compact multi-lobed butterfly with dramatic close approaches.",
    ),
    (
        "butterfly1",
        "Butterfly I",
        "PERIODIC",
        "A trefoil-like butterfly; exact and beautiful, but numerically sensitive.",
    ),
    (
        "goggles",
        "Goggles",
        "PERIODIC",
        "Two lens-shaped loops linked by rapid close passes through the center.",
    ),
    (
        "dragonfly",
        "Dragonfly",
        "PERIODIC",
        "Sharp wings, fast turns, and some of the closest encounters here.",
    ),
    (
        "yin_yang",
        "Yin-Yang I",
        "PERIODIC",
        "Interlocked lobes that trade places around a common center.",
    ),
    (
        "circumbinary",
        "Tatooine System",
        "ROBUST",
        "A planet circles outside a close binary pair of Suns.",
    ),
    (
        "trojan",
        "Trojan Earth",
        "ROBUST",
        "Earth rides near Jupiter's L4 point, sixty degrees ahead.",
    ),
]


# ---------------------------------------------------------------------------
# Data model
# ---------------------------------------------------------------------------

@dataclass
class Body:
    name: str
    mass_earths: float
    position: Vector2
    velocity: Vector2
    radius_px: int
    color: tuple[int, int, int]
    trail: deque[Vector2] = field(
        default_factory=lambda: deque(maxlen=TRAIL_LENGTH)
    )

    @property
    def mass_solar(self) -> float:
        return self.mass_earths * EARTH_MASS_IN_SOLAR_MASSES

    def clone(self) -> "Body":
        return Body(
            self.name,
            self.mass_earths,
            self.position.copy(),
            self.velocity.copy(),
            self.radius_px,
            self.color,
        )


OrbitBodyState = tuple[float, float, float, float]
OrbitFrame = tuple[OrbitBodyState, ...]


@dataclass
class PrecomputedOrbit:
    system_key: str
    duration_years: float
    frames: list[OrbitFrame]
    display_paths: list[list[Vector2]]
    initial_signature: tuple[tuple[float, float, float, float, float], ...]

    @property
    def sample_count(self) -> int:
        return max(1, len(self.frames) - 1)


@dataclass
class Button:
    rect: pygame.Rect
    label: str
    action: str
    kind: str = "normal"

    def draw(
        self,
        surface: pygame.Surface,
        font: pygame.font.Font,
        mouse_pos: tuple[int, int],
        enabled: bool = True,
    ) -> None:
        hovered = enabled and self.rect.collidepoint(mouse_pos)

        if not enabled:
            fill = (31, 35, 50)
            border = (55, 61, 82)
            text_color = (105, 112, 132)
        elif self.kind == "primary":
            fill = (120, 185, 255) if hovered else ACCENT
            border = (150, 205, 255)
            text_color = (8, 13, 24)
        elif self.kind == "success":
            fill = (65, 145, 113) if hovered else (48, 115, 90)
            border = (90, 175, 140)
            text_color = TEXT
        elif self.kind == "danger":
            fill = (130, 52, 64) if hovered else (92, 42, 52)
            border = (165, 72, 82)
            text_color = TEXT
        else:
            fill = PANEL_3 if hovered else PANEL_2
            border = BORDER
            text_color = TEXT

        pygame.draw.rect(surface, fill, self.rect, border_radius=8)
        pygame.draw.rect(surface, border, self.rect, 1, border_radius=8)

        label_surface = font.render(self.label, True, text_color)
        surface.blit(label_surface, label_surface.get_rect(center=self.rect.center))


@dataclass
class TextField:
    label: str
    key: str
    rect: pygame.Rect
    text: str = ""
    active: bool = False
    error: bool = False

    def draw(
        self,
        surface: pygame.Surface,
        label_font: pygame.font.Font,
        input_font: pygame.font.Font,
        enabled: bool,
    ) -> None:
        label_color = MUTED if enabled else (95, 101, 120)
        label_surface = label_font.render(self.label, True, label_color)
        surface.blit(label_surface, (self.rect.x, self.rect.y - 19))

        fill = (40, 48, 76) if self.active and enabled else PANEL_2
        if not enabled:
            fill = (24, 28, 43)

        border = (
            DANGER
            if self.error and enabled
            else ACCENT
            if self.active and enabled
            else BORDER
        )
        if not enabled:
            border = (50, 56, 74)

        pygame.draw.rect(surface, fill, self.rect, border_radius=7)
        pygame.draw.rect(surface, border, self.rect, 2, border_radius=7)

        shown_text = self.text if enabled else ""
        text_color = TEXT if enabled else MUTED
        text_surface = input_font.render(shown_text, True, text_color)

        old_clip = surface.get_clip()
        surface.set_clip(self.rect.inflate(-12, -8))
        surface.blit(
            text_surface,
            (
                self.rect.x + 8,
                self.rect.centery - text_surface.get_height() // 2,
            ),
        )
        surface.set_clip(old_clip)

        if enabled and self.active and (pygame.time.get_ticks() // 500) % 2 == 0:
            cursor_x = min(
                self.rect.x + 9 + text_surface.get_width(),
                self.rect.right - 7,
            )
            pygame.draw.line(
                surface,
                TEXT,
                (cursor_x, self.rect.y + 7),
                (cursor_x, self.rect.bottom - 7),
                1,
            )


@dataclass
class ZoomSlider:
    rect: pygame.Rect
    value: float = DEFAULT_ZOOM
    dragging: bool = False

    def _normalized(self) -> float:
        # Logarithmic scale gives useful control from solar-system to close-up.
        low = math.log(MIN_ZOOM)
        high = math.log(MAX_ZOOM)
        return (math.log(self.value) - low) / (high - low)

    def set_from_x(self, x: float) -> None:
        t = (x - self.rect.left) / max(self.rect.width, 1)
        t = max(0.0, min(1.0, t))
        low = math.log(MIN_ZOOM)
        high = math.log(MAX_ZOOM)
        self.value = math.exp(low + t * (high - low))

    def set_value(self, value: float) -> None:
        self.value = max(MIN_ZOOM, min(MAX_ZOOM, value))

    def handle_event(self, event: pygame.event.Event) -> bool:
        changed = False

        if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
            hitbox = self.rect.inflate(16, 20)
            if hitbox.collidepoint(event.pos):
                self.dragging = True
                self.set_from_x(event.pos[0])
                changed = True

        elif event.type == pygame.MOUSEMOTION and self.dragging:
            self.set_from_x(event.pos[0])
            changed = True

        elif event.type == pygame.MOUSEBUTTONUP and event.button == 1:
            if self.dragging:
                self.set_from_x(event.pos[0])
                self.dragging = False
                changed = True

        return changed

    def draw(
        self,
        surface: pygame.Surface,
        font: pygame.font.Font,
        label: str,
    ) -> None:
        pygame.draw.line(
            surface,
            BORDER,
            (self.rect.left, self.rect.centery),
            (self.rect.right, self.rect.centery),
            5,
        )

        filled_x = self.rect.left + self._normalized() * self.rect.width
        pygame.draw.line(
            surface,
            ACCENT,
            (self.rect.left, self.rect.centery),
            (filled_x, self.rect.centery),
            5,
        )
        pygame.draw.circle(
            surface,
            TEXT,
            (round(filled_x), self.rect.centery),
            9,
        )
        pygame.draw.circle(
            surface,
            ACCENT,
            (round(filled_x), self.rect.centery),
            9,
            2,
        )

        label_surface = font.render(
            f"{label}: {self.value:.1f} px/AU",
            True,
            TEXT,
        )
        surface.blit(label_surface, (self.rect.left, self.rect.top - 24))


@dataclass
class BodyScaleSlider:
    rect: pygame.Rect
    value: float = 1.0
    dragging: bool = False

    min_value: float = 0.25
    max_value: float = 4.0

    def _normalized(self) -> float:
        return (
            (self.value - self.min_value)
            / (self.max_value - self.min_value)
        )

    def set_from_x(self, x: float) -> None:
        t = (x - self.rect.left) / max(self.rect.width, 1)
        t = max(0.0, min(1.0, t))
        self.value = self.min_value + t * (
            self.max_value - self.min_value
        )

    def handle_event(self, event: pygame.event.Event) -> bool:
        changed = False

        if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
            if self.rect.inflate(16, 20).collidepoint(event.pos):
                self.dragging = True
                self.set_from_x(event.pos[0])
                changed = True

        elif event.type == pygame.MOUSEMOTION and self.dragging:
            self.set_from_x(event.pos[0])
            changed = True

        elif event.type == pygame.MOUSEBUTTONUP and event.button == 1:
            if self.dragging:
                self.set_from_x(event.pos[0])
                self.dragging = False
                changed = True

        return changed

    def draw(
        self,
        surface: pygame.Surface,
        font: pygame.font.Font,
        label: str = "Body size",
    ) -> None:
        pygame.draw.line(
            surface,
            BORDER,
            (self.rect.left, self.rect.centery),
            (self.rect.right, self.rect.centery),
            5,
        )

        filled_x = self.rect.left + self._normalized() * self.rect.width
        pygame.draw.line(
            surface,
            ACCENT,
            (self.rect.left, self.rect.centery),
            (filled_x, self.rect.centery),
            5,
        )

        pygame.draw.circle(
            surface,
            TEXT,
            (round(filled_x), self.rect.centery),
            9,
        )
        pygame.draw.circle(
            surface,
            ACCENT,
            (round(filled_x), self.rect.centery),
            9,
            2,
        )

        label_surface = font.render(
            f"{label}: {self.value:.2f}x",
            True,
            TEXT,
        )
        surface.blit(
            label_surface,
            (self.rect.left, self.rect.top - 24),
        )


# ---------------------------------------------------------------------------
# Physics
# ---------------------------------------------------------------------------

def circular_speed(radius_au: float, central_mass_solar: float) -> float:
    if radius_au <= 0 or central_mass_solar <= 0:
        return 0.0
    return math.sqrt(G * central_mass_solar / radius_au)


def largest_mass_index(bodies: list[Body]) -> int | None:
    if not bodies:
        return None
    return max(range(len(bodies)), key=lambda i: bodies[i].mass_earths)


def camera_anchor_info(
    bodies: list[Body],
) -> tuple[Vector2, int | None, str]:
    """
    Follow the unique largest body. If several bodies tie for largest mass,
    follow the center of that tied group so equal-mass choreographies remain
    centered instead of pinning one Sun to the middle of the screen.
    """
    if not bodies:
        return Vector2(), None, "none"

    max_mass = max(body.mass_earths for body in bodies)
    tied = [
        index
        for index, body in enumerate(bodies)
        if math.isclose(
            body.mass_earths,
            max_mass,
            rel_tol=1.0e-12,
            abs_tol=0.0,
        )
    ]

    if len(tied) == 1:
        index = tied[0]
        return bodies[index].position.copy(), index, bodies[index].name

    anchor = sum(
        (bodies[index].position for index in tied),
        Vector2(),
    ) / len(tied)
    return anchor, tied[0], f"{len(tied)} equal-largest bodies"

def all_accelerations(bodies: list[Body]) -> list[Vector2]:
    accelerations = [Vector2() for _ in bodies]

    for i in range(len(bodies)):
        for j in range(i + 1, len(bodies)):
            displacement = bodies[j].position - bodies[i].position
            r2 = displacement.length_squared() + SOFTENING**2
            gravity_vector = G * displacement * r2 ** -1.5

            accelerations[i] += bodies[j].mass_solar * gravity_vector
            accelerations[j] -= bodies[i].mass_solar * gravity_vector

    return accelerations


def leapfrog_step(bodies: list[Body], dt: float) -> None:
    accelerations = all_accelerations(bodies)

    for body, acceleration in zip(bodies, accelerations):
        body.velocity += 0.5 * acceleration * dt
        body.position += body.velocity * dt

    accelerations = all_accelerations(bodies)

    for body, acceleration in zip(bodies, accelerations):
        body.velocity += 0.5 * acceleration * dt


def total_energy(bodies: list[Body]) -> float:
    kinetic = sum(
        0.5 * body.mass_solar * body.velocity.length_squared()
        for body in bodies
    )

    potential = 0.0
    for i in range(len(bodies)):
        for j in range(i + 1, len(bodies)):
            r = math.sqrt(
                (bodies[j].position - bodies[i].position).length_squared()
                + SOFTENING**2
            )
            potential -= G * bodies[i].mass_solar * bodies[j].mass_solar / r

    return kinetic + potential


def physics_signature(
    bodies: list[Body],
) -> tuple[tuple[float, float, float, float, float], ...]:
    """Exact physics-state fingerprint used to guard preset playback."""
    return tuple(
        (
            body.mass_earths,
            body.position.x,
            body.position.y,
            body.velocity.x,
            body.velocity.y,
        )
        for body in bodies
    )


def precompute_orbit(
    system_key: str,
    initial_bodies: list[Body],
    duration_years: float,
    sample_count: int = 6000,
    integration_steps_per_sample: int = 32,
) -> PrecomputedOrbit:
    """
    Integrate one complete preset cycle at high resolution.

    The published initial data are rounded, so a tiny linear closure
    correction is distributed over the cycle. This removes a visible jump
    when playback wraps from the final sample to the first.
    """
    if duration_years <= 0:
        raise ValueError("Precomputed orbit duration must be positive.")
    if not initial_bodies:
        raise ValueError("Cannot precompute an empty system.")

    work = [body.clone() for body in initial_bodies]
    frames: list[OrbitFrame] = []

    def capture() -> OrbitFrame:
        return tuple(
            (
                body.position.x,
                body.position.y,
                body.velocity.x,
                body.velocity.y,
            )
            for body in work
        )

    frames.append(capture())
    dt = duration_years / (
        sample_count * integration_steps_per_sample
    )

    for _sample in range(sample_count):
        for _ in range(integration_steps_per_sample):
            leapfrog_step(work, dt)
        frames.append(capture())

    first = frames[0]
    last = frames[-1]
    corrected: list[OrbitFrame] = []

    for frame_index, frame in enumerate(frames):
        fraction = frame_index / sample_count
        corrected_frame: list[OrbitBodyState] = []

        for body_index, state in enumerate(frame):
            start = first[body_index]
            finish = last[body_index]
            correction = tuple(
                finish[component] - start[component]
                for component in range(4)
            )
            corrected_frame.append(
                tuple(
                    state[component] - fraction * correction[component]
                    for component in range(4)
                )
            )

        corrected.append(tuple(corrected_frame))

    # Force exact equality at the wrap point.
    corrected[-1] = corrected[0]

    display_paths: list[list[Vector2]] = [
        [] for _ in initial_bodies
    ]
    for frame in corrected:
        for body_index, state in enumerate(frame):
            display_paths[body_index].append(
                Vector2(state[0], state[1])
            )

    return PrecomputedOrbit(
        system_key=system_key,
        duration_years=duration_years,
        frames=corrected,
        display_paths=display_paths,
        initial_signature=physics_signature(initial_bodies),
    )


def apply_precomputed_state(
    orbit: PrecomputedOrbit,
    time_years: float,
    bodies: list[Body],
) -> None:
    """Interpolate body positions and velocities from cached samples."""
    if len(bodies) != len(orbit.frames[0]):
        raise ValueError("Body count does not match cached orbit.")

    wrapped_time = time_years % orbit.duration_years
    sample_position = (
        wrapped_time / orbit.duration_years * orbit.sample_count
    )
    left_index = int(sample_position)
    fraction = sample_position - left_index
    right_index = min(left_index + 1, orbit.sample_count)

    left = orbit.frames[left_index]
    right = orbit.frames[right_index]

    for body_index, body in enumerate(bodies):
        x0, y0, vx0, vy0 = left[body_index]
        x1, y1, vx1, vy1 = right[body_index]

        body.position.update(
            x0 + (x1 - x0) * fraction,
            y0 + (y1 - y0) * fraction,
        )
        body.velocity.update(
            vx0 + (vx1 - vx0) * fraction,
            vy0 + (vy1 - vy0) * fraction,
        )


# ---------------------------------------------------------------------------
# Coordinates
# ---------------------------------------------------------------------------

def world_to_screen(
    position: Vector2,
    camera: Vector2,
    zoom: float,
    viewport: pygame.Rect,
) -> Vector2:
    return Vector2(
        viewport.centerx + (position.x - camera.x) * zoom,
        viewport.centery - (position.y - camera.y) * zoom,
    )


def screen_to_world(
    screen_position: Vector2,
    camera: Vector2,
    zoom: float,
    viewport: pygame.Rect,
) -> Vector2:
    return Vector2(
        (screen_position.x - viewport.centerx) / zoom + camera.x,
        -(screen_position.y - viewport.centery) / zoom + camera.y,
    )


def choose_grid_step(zoom: float) -> float:
    desired_pixels = 90.0
    raw_step = desired_pixels / max(zoom, 1e-9)
    exponent = math.floor(math.log10(raw_step))
    fraction = raw_step / (10 ** exponent)

    if fraction < 1.5:
        nice = 1
    elif fraction < 3.5:
        nice = 2
    elif fraction < 7.5:
        nice = 5
    else:
        nice = 10

    return nice * (10 ** exponent)


# ---------------------------------------------------------------------------
# Editor helpers
# ---------------------------------------------------------------------------

def fmt(value: float) -> str:
    # Python's repr preserves an exact float round trip. This matters because
    # cached preset playback is enabled only while the physics state is
    # completely unchanged.
    return repr(float(value))


def create_fields() -> list[TextField]:
    x = INSPECTOR.x + 22
    w = INSPECTOR.width - 44
    h = 38
    y = INSPECTOR.y + 155
    gap = 67

    return [
        TextField("Name", "name", pygame.Rect(x, y, w, h)),
        TextField("Mass (Earth masses)", "mass", pygame.Rect(x, y + gap, w, h)),
        TextField("Initial x (AU)", "x", pygame.Rect(x, y + 2 * gap, w, h)),
        TextField("Initial y (AU)", "y", pygame.Rect(x, y + 3 * gap, w, h)),
        TextField("Initial vx (AU/year)", "vx", pygame.Rect(x, y + 4 * gap, w, h)),
        TextField("Initial vy (AU/year)", "vy", pygame.Rect(x, y + 5 * gap, w, h)),
    ]


def clear_fields(fields: list[TextField]) -> None:
    for field in fields:
        field.text = ""
        field.active = False
        field.error = False


def load_fields(body: Body, fields: list[TextField]) -> None:
    values = {
        "name": body.name,
        "mass": fmt(body.mass_earths),
        "x": fmt(body.position.x),
        "y": fmt(body.position.y),
        "vx": fmt(body.velocity.x),
        "vy": fmt(body.velocity.y),
    }

    for field in fields:
        field.text = values[field.key]
        field.active = False
        field.error = False


def update_fields_from_body(body: Body, fields: list[TextField]) -> None:
    mapping = {field.key: field for field in fields}
    if not mapping["x"].active:
        mapping["x"].text = fmt(body.position.x)
    if not mapping["y"].active:
        mapping["y"].text = fmt(body.position.y)
    if not mapping["vx"].active:
        mapping["vx"].text = fmt(body.velocity.x)
    if not mapping["vy"].active:
        mapping["vy"].text = fmt(body.velocity.y)
    if not mapping["mass"].active:
        mapping["mass"].text = fmt(body.mass_earths)
    if not mapping["name"].active:
        mapping["name"].text = body.name


def apply_valid_field_values_live(body: Body, fields: list[TextField]) -> None:
    mapping = {field.key: field for field in fields}

    name = mapping["name"].text.strip()
    if name:
        body.name = name
        mapping["name"].error = False
    else:
        mapping["name"].error = True

    numeric: dict[str, float] = {}
    for key in ("mass", "x", "y", "vx", "vy"):
        try:
            value = float(mapping[key].text)
            if not math.isfinite(value):
                raise ValueError
            numeric[key] = value
            mapping[key].error = False
        except ValueError:
            mapping[key].error = True

    if "mass" in numeric:
        if numeric["mass"] > 0:
            body.mass_earths = numeric["mass"]
            mapping["mass"].error = False
        else:
            mapping["mass"].error = True

    if "x" in numeric:
        body.position.x = numeric["x"]
    if "y" in numeric:
        body.position.y = numeric["y"]
    if "vx" in numeric:
        body.velocity.x = numeric["vx"]
    if "vy" in numeric:
        body.velocity.y = numeric["vy"]




def unique_name(base: str, bodies: list[Body]) -> str:
    existing = {body.name for body in bodies}
    if base not in existing:
        return base

    number = 2
    while f"{base} {number}" in existing:
        number += 1
    return f"{base} {number}"


def add_preset_body(
    preset_name: str,
    bodies: list[Body],
    camera: Vector2,
) -> Body:
    mass, suggested_radius, radius_px, color = PRESETS[preset_name]

    if not bodies:
        position = camera.copy()
        velocity = Vector2()
    else:
        largest_index = largest_mass_index(bodies)
        assert largest_index is not None
        central = bodies[largest_index]

        if preset_name == "Sun":
            # Place an additional star where the user is currently looking.
            position = camera.copy()
            velocity = Vector2()
        else:
            radius = max(suggested_radius, 0.25)
            angle = math.radians((len(bodies) * 47) % 360)
            radial = Vector2(math.cos(angle), math.sin(angle))
            tangent = Vector2(-radial.y, radial.x)

            position = central.position + radial * radius
            velocity = central.velocity + tangent * circular_speed(
                radius,
                central.mass_solar,
            )

    return Body(
        unique_name(preset_name, bodies),
        mass,
        position,
        velocity,
        radius_px,
        color,
    )



def build_system(
    system_key: str,
) -> tuple[list[Body], float, int, float]:
    """
    Return bodies, useful zoom, live-physics accuracy, and cycle duration.

    The named exotic orbits use published equal-mass initial conditions with
    G = m = 1, converted into this simulation's AU/year/solar-mass units.
    """

    sun_mass_earths = 332_946.0
    sun_mass_solar = sun_mass_earths * EARTH_MASS_IN_SOLAR_MASSES
    velocity_scale = math.sqrt(G * sun_mass_solar)

    def body(
        name: str,
        mass: float,
        x: float,
        y: float,
        vx: float,
        vy: float,
        radius: int,
        color: tuple[int, int, int],
    ) -> Body:
        return Body(
            name,
            mass,
            Vector2(x, y),
            Vector2(vx, vy),
            radius,
            color,
        )

    def equal_sun_euler_orbit(
        vx_unit: float,
        vy_unit: float,
    ) -> list[Body]:
        """
        Published Euler-configuration convention:
            r1=(-1,0), r2=(1,0), r3=(0,0)
            v1=v2=(vx,vy), v3=-2(vx,vy)
        """
        vx = vx_unit * velocity_scale
        vy = vy_unit * velocity_scale
        return [
            body(
                "Sun A",
                sun_mass_earths,
                -1.0,
                0.0,
                vx,
                vy,
                13,
                BODY_COLORS[4],
            ),
            body(
                "Sun B",
                sun_mass_earths,
                1.0,
                0.0,
                vx,
                vy,
                13,
                (255, 155, 85),
            ),
            body(
                "Sun C",
                sun_mass_earths,
                0.0,
                0.0,
                -2.0 * vx,
                -2.0 * vy,
                13,
                (255, 235, 135),
            ),
        ]

    if system_key == "figure8":
        # High-precision Chenciner-Montgomery figure-eight initial state.
        vx = 0.4662036850 * velocity_scale
        vy = 0.4323657300 * velocity_scale
        return [
            body(
                "Sun A",
                sun_mass_earths,
                -0.97000436,
                0.24308753,
                vx,
                vy,
                13,
                BODY_COLORS[4],
            ),
            body(
                "Sun B",
                sun_mass_earths,
                0.97000436,
                -0.24308753,
                vx,
                vy,
                13,
                (255, 155, 85),
            ),
            body(
                "Sun C",
                sun_mass_earths,
                0.0,
                0.0,
                -2.0 * vx,
                -2.0 * vy,
                13,
                (255, 235, 135),
            ),
        ], 250.0, 30, 6.32591398 / velocity_scale

    # Published Šuvakov-Dmitrašinović initial velocities.
    # A high accuracy factor is important because several families contain
    # very close approaches where a coarse timestep can destroy the orbit.
    exotic: dict[str, tuple[float, float, float, float]] = {
        "moth1": (0.46444, 0.39606, 245.0, 14.8939),
        "moth2": (0.43917, 0.45297, 245.0, 28.6703),
        "butterfly3": (0.40592, 0.23016, 255.0, 13.8658),
        "butterfly1": (0.30689, 0.12551, 255.0, 6.2356),
        "goggles": (0.08330, 0.12789, 250.0, 10.4668),
        "dragonfly": (0.08058, 0.58884, 245.0, 21.2710),
        # Shorter-period published Yin-Yang I initial condition.
        "yin_yang": (0.28270, 0.32721, 255.0, 10.9626),
    }

    if system_key in exotic:
        vx_unit, vy_unit, zoom, period_units = exotic[system_key]
        return (
            equal_sun_euler_orbit(vx_unit, vy_unit),
            zoom,
            50,
            period_units / velocity_scale,
        )

    if system_key == "circumbinary":
        separation = 0.5
        inner_speed = math.sqrt(
            G * sun_mass_solar / (2.0 * separation)
        )
        inner_angular_speed = inner_speed / (separation / 2.0)
        inner_period = 2.0 * math.pi / inner_angular_speed

        # Fifteen binary revolutions per one outer revolution makes the
        # cached path join cleanly while preserving the Tatooine look.
        period_ratio = 15
        planet_radius = separation * period_ratio ** (2.0 / 3.0)
        planet_speed = math.sqrt(
            G * (2.0 * sun_mass_solar) / planet_radius
        )

        return [
            body(
                "Sun A",
                sun_mass_earths,
                -separation / 2,
                0,
                0,
                -inner_speed,
                13,
                BODY_COLORS[4],
            ),
            body(
                "Sun B",
                sun_mass_earths,
                separation / 2,
                0,
                0,
                inner_speed,
                13,
                (255, 150, 80),
            ),
            body(
                "Tatooine",
                1.0,
                planet_radius,
                0,
                0,
                planet_speed,
                6,
                BODY_COLORS[0],
            ),
        ], 145.0, 12, period_ratio * inner_period

    if system_key == "trojan":
        jupiter_mass_earths = 317.8
        jupiter_mass_solar = (
            jupiter_mass_earths * EARTH_MASS_IN_SOLAR_MASSES
        )
        separation = 5.203
        total = sun_mass_solar + jupiter_mass_solar
        mu = jupiter_mass_solar / total
        angular_speed = math.sqrt(G * total / separation**3)

        sun_x = -mu * separation
        jupiter_x = (1.0 - mu) * separation
        l4_x = (0.5 - mu) * separation
        l4_y = math.sqrt(3.0) * separation / 2.0

        return [
            body(
                "Sun",
                sun_mass_earths,
                sun_x,
                0,
                0,
                angular_speed * sun_x,
                14,
                BODY_COLORS[4],
            ),
            body(
                "Jupiter",
                jupiter_mass_earths,
                jupiter_x,
                0,
                0,
                angular_speed * jupiter_x,
                10,
                BODY_COLORS[3],
            ),
            body(
                "Trojan Earth",
                1.0,
                l4_x,
                l4_y,
                -angular_speed * l4_y,
                angular_speed * l4_x,
                6,
                BODY_COLORS[6],
            ),
        ], 78.0, 12, 2.0 * math.pi / angular_speed

    raise ValueError(f"Unknown system preset: {system_key}")

def system_card_rects() -> list[tuple[str, pygame.Rect]]:
    cards: list[tuple[str, pygame.Rect]] = []
    card_width = 500
    card_height = 84
    start_x = 115
    start_y = 135
    gap_x = 26
    gap_y = 14

    for index, (key, _title, _status, _description) in enumerate(SYSTEM_INFO):
        column = index % 2
        row = index // 2
        cards.append(
            (
                key,
                pygame.Rect(
                    start_x + column * (card_width + gap_x),
                    start_y + row * (card_height + gap_y),
                    card_width,
                    card_height,
                ),
            )
        )

    return cards


def draw_system_gallery(
    screen: pygame.Surface,
    fonts: dict[str, pygame.font.Font],
) -> None:
    overlay = pygame.Surface((WIDTH, HEIGHT), pygame.SRCALPHA)
    overlay.fill((0, 0, 0, 190))
    screen.blit(overlay, (0, 0))

    panel = pygame.Rect(75, 70, 1130, 710)
    pygame.draw.rect(screen, PANEL, panel, border_radius=16)
    pygame.draw.rect(screen, BORDER, panel, 2, border_radius=16)

    title = fonts["title"].render("Epic orbit gallery", True, TEXT)
    subtitle = fonts["body"].render(
        "Green presets are linearly stable; orange presets are exact periodic solutions but sensitive.",
        True,
        MUTED,
    )
    screen.blit(title, (110, 88))
    screen.blit(subtitle, (112, 124))

    info_by_key = {
        key: (title_text, status, description)
        for key, title_text, status, description in SYSTEM_INFO
    }
    mouse_pos = pygame.mouse.get_pos()

    for key, rect in system_card_rects():
        title_text, status, description = info_by_key[key]
        hovered = rect.collidepoint(mouse_pos)
        fill = PANEL_3 if hovered else PANEL_2

        pygame.draw.rect(screen, fill, rect, border_radius=10)
        pygame.draw.rect(
            screen,
            ACCENT if hovered else BORDER,
            rect,
            2 if hovered else 1,
            border_radius=10,
        )

        icon_center = (rect.x + 31, rect.centery)
        pygame.draw.circle(screen, ACCENT, icon_center, 10, 2)
        pygame.draw.circle(screen, BODY_COLORS[4], icon_center, 4)

        if status == "STABLE":
            badge_fill = (48, 115, 90)
            badge_border = (90, 175, 140)
        elif status == "ROBUST":
            badge_fill = (50, 82, 125)
            badge_border = (90, 145, 205)
        else:
            badge_fill = (115, 78, 35)
            badge_border = (185, 130, 65)

        badge = pygame.Rect(rect.right - 93, rect.y + 12, 78, 24)
        pygame.draw.rect(screen, badge_fill, badge, border_radius=7)
        pygame.draw.rect(screen, badge_border, badge, 1, border_radius=7)
        badge_surface = fonts["small"].render(status, True, TEXT)
        screen.blit(
            badge_surface,
            badge_surface.get_rect(center=badge.center),
        )

        title_surface = fonts["heading"].render(title_text, True, TEXT)
        description_surface = fonts["small"].render(
            description,
            True,
            MUTED,
        )
        screen.blit(title_surface, (rect.x + 57, rect.y + 14))
        screen.blit(description_surface, (rect.x + 57, rect.y + 50))

    close_rect = pygame.Rect(panel.right - 125, panel.bottom - 62, 90, 34)
    pygame.draw.rect(screen, PANEL_2, close_rect, border_radius=8)
    pygame.draw.rect(screen, BORDER, close_rect, 1, border_radius=8)
    close_surface = fonts["small"].render("Close", True, TEXT)
    screen.blit(close_surface, close_surface.get_rect(center=close_rect.center))

    hint = fonts["small"].render(
        "Do not drag or edit a preset if you want it to retain its published orbit.",
        True,
        MUTED,
    )
    screen.blit(hint, (112, panel.bottom - 82))

def draw_precompute_screen(
    screen: pygame.Surface,
    fonts: dict[str, pygame.font.Font],
    title: str,
) -> None:
    screen.fill(BACKGROUND)

    panel = pygame.Rect(270, 285, 740, 250)
    pygame.draw.rect(screen, PANEL, panel, border_radius=16)
    pygame.draw.rect(screen, BORDER, panel, 2, border_radius=16)

    heading = fonts["title"].render(
        "Precalculating orbit...",
        True,
        TEXT,
    )
    name = fonts["heading"].render(title, True, ACCENT)
    detail = fonts["body"].render(
        "Computing one high-accuracy cycle. This only happens when the preset is loaded.",
        True,
        MUTED,
    )
    detail_2 = fonts["small"].render(
        "Afterward, playback can run extremely fast without numerical drift.",
        True,
        MUTED,
    )

    screen.blit(heading, heading.get_rect(center=(WIDTH // 2, 345)))
    screen.blit(name, name.get_rect(center=(WIDTH // 2, 402)))
    screen.blit(detail, detail.get_rect(center=(WIDTH // 2, 452)))
    screen.blit(detail_2, detail_2.get_rect(center=(WIDTH // 2, 486)))
    pygame.display.flip()
    pygame.event.pump()


def find_body_at_screen(
    mouse: Vector2,
    bodies: list[Body],
    camera: Vector2,
    zoom: float,
    viewport: pygame.Rect,
) -> int | None:
    candidates: list[tuple[float, int]] = []

    for index, body in enumerate(bodies):
        point = world_to_screen(body.position, camera, zoom, viewport)
        distance = mouse.distance_to(point)
        hit_radius = max(body.radius_px + 8, 13)
        if distance <= hit_radius:
            candidates.append((distance, index))

    if not candidates:
        return None

    candidates.sort()
    return candidates[0][1]


# ---------------------------------------------------------------------------
# Drawing
# ---------------------------------------------------------------------------

def draw_grid(
    surface: pygame.Surface,
    camera: Vector2,
    zoom: float,
    viewport: pygame.Rect,
    fonts: dict[str, pygame.font.Font],
) -> None:
    pygame.draw.rect(surface, BACKGROUND, viewport)

    step = choose_grid_step(zoom)
    left_world = screen_to_world(
        Vector2(viewport.left, viewport.centery),
        camera,
        zoom,
        viewport,
    ).x
    right_world = screen_to_world(
        Vector2(viewport.right, viewport.centery),
        camera,
        zoom,
        viewport,
    ).x
    top_world = screen_to_world(
        Vector2(viewport.centerx, viewport.top),
        camera,
        zoom,
        viewport,
    ).y
    bottom_world = screen_to_world(
        Vector2(viewport.centerx, viewport.bottom),
        camera,
        zoom,
        viewport,
    ).y

    start_x = math.floor(left_world / step) * step
    end_x = math.ceil(right_world / step) * step
    start_y = math.floor(bottom_world / step) * step
    end_y = math.ceil(top_world / step) * step

    x = start_x
    count = 0
    while x <= end_x and count < 500:
        screen_x = world_to_screen(Vector2(x, 0), camera, zoom, viewport).x
        is_axis = abs(x) < step * 1e-6
        pygame.draw.line(
            surface,
            GRID_MAJOR if is_axis else GRID,
            (screen_x, viewport.top),
            (screen_x, viewport.bottom),
            2 if is_axis else 1,
        )
        x += step
        count += 1

    y = start_y
    count = 0
    while y <= end_y and count < 500:
        screen_y = world_to_screen(Vector2(0, y), camera, zoom, viewport).y
        is_axis = abs(y) < step * 1e-6
        pygame.draw.line(
            surface,
            GRID_MAJOR if is_axis else GRID,
            (viewport.left, screen_y),
            (viewport.right, screen_y),
            2 if is_axis else 1,
        )
        y += step
        count += 1

    pygame.draw.rect(surface, BORDER, viewport, 1, border_radius=10)

    scale_label = fonts["small"].render(
        f"grid: {step:g} AU",
        True,
        MUTED,
    )
    surface.blit(scale_label, (viewport.left + 12, viewport.bottom - 26))


def draw_arrow(
    surface: pygame.Surface,
    start: Vector2,
    end: Vector2,
    color: tuple[int, int, int],
) -> None:
    pygame.draw.line(surface, color, start, end, 2)

    direction = end - start
    if direction.length_squared() < 1:
        return

    direction = direction.normalize()
    perpendicular = Vector2(-direction.y, direction.x)

    left = end - direction * 9 + perpendicular * 5
    right = end - direction * 9 - perpendicular * 5
    pygame.draw.polygon(surface, color, [end, left, right])


def draw_editor_bodies(
    surface: pygame.Surface,
    bodies: list[Body],
    selected: int | None,
    camera: Vector2,
    zoom: float,
    viewport: pygame.Rect,
    fonts: dict[str, pygame.font.Font],
    body_scale: float,
) -> None:
    for index, body in enumerate(bodies):
        point = world_to_screen(body.position, camera, zoom, viewport)
        draw_radius = max(1, round(body.radius_px * body_scale))

        velocity_end_world = body.position + body.velocity * 0.08
        velocity_end = world_to_screen(
            velocity_end_world,
            camera,
            zoom,
            viewport,
        )

        arrow_vector = velocity_end - point
        if arrow_vector.length() > 130:
            velocity_end = point + arrow_vector.normalize() * 130

        draw_arrow(surface, point, velocity_end, body.color)

        if index == selected:
            pygame.draw.circle(
                surface,
                ACCENT,
                point,
                draw_radius + 7,
                2,
            )

        pygame.draw.circle(surface, body.color, point, draw_radius)

        label = fonts["small"].render(body.name, True, body.color)
        surface.blit(
            label,
            (point.x + draw_radius + 6, point.y - draw_radius - 4),
        )


def draw_editor(
    screen: pygame.Surface,
    bodies: list[Body],
    selected: int | None,
    fields: list[TextField],
    toolbar_buttons: list[Button],
    preset_buttons: list[Button],
    camera: Vector2,
    slider: ZoomSlider,
    body_scale_slider: BodyScaleSlider,
    status: str,
    fonts: dict[str, pygame.font.Font],
    dragging_body: bool,
) -> None:
    screen.fill(BACKGROUND)

    title = fonts["title"].render("Gravity Simulation V6.5 Fixed", True, TEXT)
    subtitle = fonts["body"].render(
        "Start empty. Add, drag, and edit bodies directly.",
        True,
        MUTED,
    )
    screen.blit(title, (22, 18))
    screen.blit(subtitle, (24, 62))

    mouse_pos = pygame.mouse.get_pos()

    for button in toolbar_buttons:
        if button.action in ("duplicate", "delete"):
            enabled = selected is not None
        elif button.action in ("start", "clear_all"):
            enabled = bool(bodies)
        else:
            enabled = True
        button.draw(screen, fonts["small"], mouse_pos, enabled)

    draw_grid(screen, camera, slider.value, EDITOR_CANVAS, fonts)
    draw_editor_bodies(
        screen,
        bodies,
        selected,
        camera,
        slider.value,
        EDITOR_CANVAS,
        fonts,
        body_scale_slider.value,
    )

    canvas_hint = fonts["small"].render(
        "Left-drag body: move | wheel/slider: zoom | right-drag: pan",
        True,
        MUTED,
    )
    screen.blit(canvas_hint, (EDITOR_CANVAS.x + 14, EDITOR_CANVAS.y + 12))

    slider.draw(screen, fonts["small"], "Zoom")
    body_scale_slider.draw(screen, fonts["small"])

    if not bodies:
        message = fonts["heading"].render(
            "No bodies yet — open Orbit gallery or choose a body preset.",
            True,
            MUTED,
        )
        screen.blit(message, message.get_rect(center=EDITOR_CANVAS.center))

    if dragging_body and selected is not None:
        body = bodies[selected]
        coordinate = fonts["body"].render(
            f"x={body.position.x:.5g} AU, y={body.position.y:.5g} AU",
            True,
            TEXT,
        )
        box = coordinate.get_rect()
        box.topleft = (EDITOR_CANVAS.x + 14, EDITOR_CANVAS.y + 42)
        bg = box.inflate(16, 10)
        pygame.draw.rect(screen, (12, 15, 28), bg, border_radius=6)
        screen.blit(coordinate, box)

    pygame.draw.rect(screen, PANEL, INSPECTOR, border_radius=12)
    pygame.draw.rect(screen, BORDER, INSPECTOR, 1, border_radius=12)

    heading = fonts["heading"].render("Selected body", True, MUTED)
    screen.blit(heading, (INSPECTOR.x + 22, INSPECTOR.y + 19))

    if selected is None:
        name_surface = fonts["title_small"].render("None", True, TEXT)
        summary = fonts["small"].render(
            "Add or click a body to edit it.",
            True,
            MUTED,
        )
    else:
        body = bodies[selected]
        name_surface = fonts["title_small"].render(body.name, True, TEXT)
        summary = fonts["small"].render(
            f"{body.mass_earths:g} Earth masses",
            True,
            body.color,
        )

    screen.blit(name_surface, (INSPECTOR.x + 22, INSPECTOR.y + 48))
    screen.blit(summary, (INSPECTOR.x + 24, INSPECTOR.y + 91))

    for field in fields:
        field.draw(
            screen,
            fonts["small"],
            fonts["body"],
            enabled=selected is not None,
        )

    preset_title = fonts["heading"].render("Add a body", True, TEXT)
    screen.blit(preset_title, (INSPECTOR.x + 22, INSPECTOR.y + 575))

    for button in preset_buttons:
        button.draw(screen, fonts["small"], mouse_pos)

    status_surface = fonts["small"].render(status, True, MUTED)
    screen.blit(status_surface, (INSPECTOR.x + 22, INSPECTOR.bottom - 31))


def draw_simulation(
    screen: pygame.Surface,
    bodies: list[Body],
    camera: Vector2,
    slider: ZoomSlider,
    paused: bool,
    trails_enabled: bool,
    elapsed: float,
    speed: float,
    initial_energy: float,
    followed_index: int,
    camera_label: str,
    playback_orbit: PrecomputedOrbit | None,
    body_scale: float,
    fonts: dict[str, pygame.font.Font],
    sim_buttons: list[Button],
) -> None:
    viewport = pygame.Rect(0, 0, WIDTH, HEIGHT)
    screen.fill(BACKGROUND)

    origin = world_to_screen(Vector2(), camera, slider.value, viewport)
    pygame.draw.line(screen, GRID_MAJOR, (0, origin.y), (WIDTH, origin.y), 1)
    pygame.draw.line(screen, GRID_MAJOR, (origin.x, 0), (origin.x, HEIGHT), 1)

    if trails_enabled and playback_orbit is not None:
        for body_index, path in enumerate(playback_orbit.display_paths):
            # Downsample only for drawing; body motion still interpolates
            # from every cached sample.
            stride = max(1, len(path) // 1800)
            points = [
                world_to_screen(
                    point,
                    camera,
                    slider.value,
                    viewport,
                )
                for point in path[::stride]
            ]
            if len(points) >= 2:
                pygame.draw.lines(
                    screen,
                    bodies[body_index].color,
                    False,
                    points,
                    1,
                )

    elif trails_enabled:
        for body in bodies:
            if len(body.trail) >= 2:
                points = [
                    world_to_screen(point, camera, slider.value, viewport)
                    for point in body.trail
                ]
                pygame.draw.lines(screen, body.color, False, points, 1)

    for index, body in enumerate(bodies):
        point = world_to_screen(
            body.position,
            camera,
            slider.value,
            viewport,
        )
        draw_radius = max(1, round(body.radius_px * body_scale))

        if index == followed_index:
            pygame.draw.circle(
                screen,
                ACCENT,
                point,
                draw_radius + 7,
                2,
            )

        pygame.draw.circle(screen, body.color, point, draw_radius)

        label = fonts["small"].render(body.name, True, body.color)
        screen.blit(
            label,
            (point.x + draw_radius + 6, point.y - draw_radius - 4),
        )

    current_energy = total_energy(bodies)
    drift = (
        0.0
        if initial_energy == 0
        else (current_energy - initial_energy) / abs(initial_energy)
    )

    hud = pygame.Surface((390, 230), pygame.SRCALPHA)
    hud.fill((12, 15, 28, 220))
    screen.blit(hud, (14, 14))

    lines = [
        "PAUSED" if paused else "RUNNING",
        f"Bodies: {len(bodies)}",
        f"Elapsed: {elapsed:.3f} years",
        f"Speed: {speed:g}x",
        f"Following: {camera_label}",
        f"Zoom: {slider.value:.1f} px/AU",
        (
            "Playback: PRECOMPUTED"
            if playback_orbit is not None
            else "Playback: LIVE PHYSICS"
        ),
        f"Relative energy drift: {drift:+.2e}",
    ]

    y = 27
    for line in lines:
        color = ACCENT if line in ("PAUSED", "RUNNING") else TEXT
        surface = fonts["body"].render(line, True, color)
        screen.blit(surface, (28, y))
        y += 25

    mouse_pos = pygame.mouse.get_pos()
    for button in sim_buttons:
        button.draw(screen, fonts["small"], mouse_pos)

    slider.draw(screen, fonts["small"], "Zoom")

    controls = (
        "SPACE pause | R reset | E editor | T trails | +/- time speed (cached presets up to 256x)"
    )
    surface = fonts["small"].render(controls, True, MUTED)
    screen.blit(surface, (18, HEIGHT - 28))


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> None:
    pygame.init()
    pygame.display.set_caption("Gravity Simulation V6.5 Fixed")
    screen = pygame.display.set_mode((WIDTH, HEIGHT))
    clock = pygame.time.Clock()

    fonts = {
        "title": pygame.font.SysFont("segoeui", 32, bold=True),
        "title_small": pygame.font.SysFont("segoeui", 27, bold=True),
        "heading": pygame.font.SysFont("segoeui", 18, bold=True),
        "body": pygame.font.SysFont("consolas", 17),
        "small": pygame.font.SysFont("consolas", 13),
    }

    # No bodies by default.
    editable_bodies: list[Body] = []
    selected: int | None = None
    fields = create_fields()
    clear_fields(fields)

    toolbar_buttons = [
        Button(pygame.Rect(420, 18, 92, 36), "Duplicate", "duplicate"),
        Button(pygame.Rect(522, 18, 78, 36), "Delete", "delete", "danger"),
        Button(pygame.Rect(610, 18, 102, 36), "Center largest", "center"),
        Button(pygame.Rect(722, 18, 100, 36), "Clear all", "clear_all", "danger"),
        Button(pygame.Rect(832, 18, 145, 36), "Orbit gallery", "gallery", "primary"),
        Button(pygame.Rect(1065, 18, 190, 44), "Start simulation", "start", "success"),
    ]

    preset_buttons: list[Button] = []
    for index, name in enumerate(PRESETS):
        column = index % 3
        row = index // 3
        preset_buttons.append(
            Button(
                pygame.Rect(
                    INSPECTOR.x + 22 + column * 116,
                    INSPECTOR.y + 615 + row * 43,
                    106,
                    34,
                ),
                name,
                f"preset:{name}",
                "primary" if name == "Custom" else "normal",
            )
        )

    sim_buttons = [
        Button(pygame.Rect(WIDTH - 235, 18, 100, 38), "Reset", "reset", "danger"),
        Button(pygame.Rect(WIDTH - 125, 18, 100, 38), "Editor", "editor"),
        Button(pygame.Rect(WIDTH - 235, 66, 210, 36), "Pause / Resume", "pause"),
    ]

    editor_camera = Vector2()
    editor_slider = ZoomSlider(
        pygame.Rect(
            EDITOR_CANVAS.left + 155,
            EDITOR_CANVAS.bottom - 52,
            EDITOR_CANVAS.width - 310,
            20,
        ),
        DEFAULT_ZOOM,
    )

    sim_slider = ZoomSlider(
        pygame.Rect(WIDTH - 405, HEIGHT - 58, 360, 20),
        DEFAULT_ZOOM,
    )

    body_scale_slider = BodyScaleSlider(
        pygame.Rect(
            EDITOR_CANVAS.left + 155,
            EDITOR_CANVAS.bottom - 92,
            EDITOR_CANVAS.width - 310,
            20,
        ),
        1.0,
    )

    sim_body_scale_slider = BodyScaleSlider(
        pygame.Rect(WIDTH - 405, HEIGHT - 102, 360, 20),
        1.0,
    )

    mode = "editor"
    status = "Choose a ready-made system or add individual bodies."
    gallery_open = True

    dragging_body = False
    body_drag_offset = Vector2()
    panning = False
    pan_last = Vector2()

    initial_bodies: list[Body] = []
    bodies: list[Body] = []

    paused = False
    trails_enabled = True
    elapsed = 0.0
    speed = 1.0
    initial_energy = 0.0
    trail_counter = 0

    base_dt = 1.0 / 365.25 / 4.0
    substeps = 12
    physics_accuracy = 10
    physics_step_budget = 0.0

    active_gallery_key: str | None = None
    preset_is_clean = False
    precomputed_orbit: PrecomputedOrbit | None = None
    playback_orbit: PrecomputedOrbit | None = None
    playback_time = 0.0

    def invalidate_preset_playback() -> None:
        nonlocal active_gallery_key, preset_is_clean, precomputed_orbit
        if preset_is_clean:
            active_gallery_key = None
            preset_is_clean = False
            precomputed_orbit = None

    def reset_simulation() -> None:
        nonlocal bodies, elapsed, initial_energy, trail_counter, paused
        nonlocal physics_step_budget, playback_time
        bodies = [body.clone() for body in initial_bodies]
        elapsed = 0.0
        initial_energy = total_energy(bodies)
        trail_counter = 0
        paused = False
        physics_step_budget = 0.0
        playback_time = 0.0

        if playback_orbit is not None:
            apply_precomputed_state(playback_orbit, 0.0, bodies)

    running = True
    while running:
        clock.tick(FPS)
        mouse = Vector2(pygame.mouse.get_pos())

        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False
                continue

            if event.type == pygame.KEYDOWN and event.key == pygame.K_ESCAPE:
                if mode == "editor" and gallery_open:
                    gallery_open = False
                else:
                    running = False
                continue

            if mode == "editor":
                if gallery_open:
                    if event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                        chosen_key: str | None = None
                        for key, rect in system_card_rects():
                            if rect.collidepoint(event.pos):
                                chosen_key = key
                                break

                        close_rect = pygame.Rect(1080, 718, 90, 34)
                        if close_rect.collidepoint(event.pos):
                            gallery_open = False
                        elif chosen_key is not None:
                            (
                                editable_bodies,
                                suggested_zoom,
                                physics_accuracy,
                                cycle_duration,
                            ) = build_system(chosen_key)
                            selected = 0
                            load_fields(editable_bodies[selected], fields)
                            editor_slider.set_value(suggested_zoom)

                            editor_camera, _, _ = camera_anchor_info(
                                editable_bodies
                            )

                            chosen_title = next(
                                title_text
                                for key, title_text, _status, _description in SYSTEM_INFO
                                if key == chosen_key
                            )

                            gallery_open = False
                            draw_precompute_screen(
                                screen,
                                fonts,
                                chosen_title,
                            )
                            precomputed_orbit = precompute_orbit(
                                chosen_key,
                                editable_bodies,
                                cycle_duration,
                            )
                            playback_orbit = None
                            active_gallery_key = chosen_key
                            preset_is_clean = True
                            status = (
                                f"Loaded and precalculated {chosen_title}. "
                                "Editing a body will switch to live physics."
                            )

                    continue

                if selected is not None:
                    apply_valid_field_values_live(
                        editable_bodies[selected],
                        fields,
                    )

                slider_changed = editor_slider.handle_event(event)
                body_scale_changed = body_scale_slider.handle_event(event)

                if slider_changed:
                    status = "Zoom changed."
                elif body_scale_changed:
                    status = "Body display size changed."

                if event.type == pygame.MOUSEBUTTONDOWN:
                    if event.button == 1:
                        clicked_field = False

                        for field in fields:
                            field.active = (
                                selected is not None
                                and field.rect.collidepoint(event.pos)
                            )
                            clicked_field = clicked_field or field.active

                        if (
                            EDITOR_CANVAS.collidepoint(event.pos)
                            and not editor_slider.rect.inflate(16, 24).collidepoint(event.pos)
                        ):
                            body_index = find_body_at_screen(
                                mouse,
                                editable_bodies,
                                editor_camera,
                                editor_slider.value,
                                EDITOR_CANVAS,
                            )

                            if body_index is not None:
                                selected = body_index
                                load_fields(editable_bodies[selected], fields)

                                body_world = editable_bodies[selected].position
                                mouse_world = screen_to_world(
                                    mouse,
                                    editor_camera,
                                    editor_slider.value,
                                    EDITOR_CANVAS,
                                )
                                body_drag_offset = body_world - mouse_world
                                dragging_body = True
                                status = f"Dragging {editable_bodies[selected].name}."
                            else:
                                dragging_body = False

                        for button in toolbar_buttons:
                            if not button.rect.collidepoint(event.pos):
                                continue

                            if button.action == "duplicate" and selected is not None:
                                invalidate_preset_playback()
                                copy_body = editable_bodies[selected].clone()
                                copy_body.name = unique_name(
                                    editable_bodies[selected].name,
                                    editable_bodies,
                                )
                                copy_body.position += Vector2(0.15, 0.15)
                                copy_body.color = random.choice(BODY_COLORS)
                                editable_bodies.append(copy_body)
                                selected = len(editable_bodies) - 1
                                load_fields(editable_bodies[selected], fields)
                                status = f"Duplicated as {copy_body.name}."

                            elif button.action == "delete" and selected is not None:
                                invalidate_preset_playback()
                                deleted_name = editable_bodies[selected].name
                                editable_bodies.pop(selected)

                                if editable_bodies:
                                    selected = min(
                                        selected,
                                        len(editable_bodies) - 1,
                                    )
                                    load_fields(editable_bodies[selected], fields)
                                else:
                                    selected = None
                                    clear_fields(fields)

                                status = f"Deleted {deleted_name}."

                            elif button.action == "center":
                                editor_camera, _, _ = camera_anchor_info(editable_bodies)
                                status = "Centered on the largest-mass body."

                            elif button.action == "clear_all" and editable_bodies:
                                invalidate_preset_playback()
                                editable_bodies.clear()
                                selected = None
                                clear_fields(fields)
                                editor_camera = Vector2()
                                dragging_body = False
                                status = "Cleared all bodies."

                            elif button.action == "gallery":
                                gallery_open = True

                            elif button.action == "start" and editable_bodies:
                                initial_bodies = [
                                    body.clone() for body in editable_bodies
                                ]

                                if (
                                    preset_is_clean
                                    and precomputed_orbit is not None
                                    and physics_signature(editable_bodies)
                                    == precomputed_orbit.initial_signature
                                ):
                                    playback_orbit = precomputed_orbit
                                else:
                                    playback_orbit = None

                                reset_simulation()
                                sim_slider.set_value(editor_slider.value)
                                sim_body_scale_slider.value = (
                                    body_scale_slider.value
                                )
                                mode = "simulation"

                        for button in preset_buttons:
                            if button.rect.collidepoint(event.pos):
                                invalidate_preset_playback()
                                preset_name = button.action.split(":", 1)[1]
                                new_body = add_preset_body(
                                    preset_name,
                                    editable_bodies,
                                    editor_camera,
                                )
                                editable_bodies.append(new_body)
                                selected = len(editable_bodies) - 1
                                load_fields(editable_bodies[selected], fields)

                                largest = largest_mass_index(editable_bodies)
                                if largest is not None:
                                    editor_camera = editable_bodies[
                                        largest
                                    ].position.copy()

                                status = f"Added {new_body.name}."
                                break

                        if not clicked_field and selected is None:
                            clear_fields(fields)

                    elif (
                        event.button == 3
                        and EDITOR_CANVAS.collidepoint(event.pos)
                    ):
                        panning = True
                        pan_last = mouse

                elif event.type == pygame.MOUSEBUTTONUP:
                    if event.button == 1:
                        dragging_body = False
                        if selected is not None:
                            update_fields_from_body(
                                editable_bodies[selected],
                                fields,
                            )
                            status = f"Updated {editable_bodies[selected].name}."

                    elif event.button == 3:
                        panning = False

                elif event.type == pygame.MOUSEMOTION:
                    if dragging_body and selected is not None:
                        invalidate_preset_playback()
                        world = screen_to_world(
                            mouse,
                            editor_camera,
                            editor_slider.value,
                            EDITOR_CANVAS,
                        )
                        editable_bodies[selected].position = (
                            world + body_drag_offset
                        )
                        update_fields_from_body(
                            editable_bodies[selected],
                            fields,
                        )

                    elif panning:
                        delta = mouse - pan_last
                        editor_camera.x -= delta.x / editor_slider.value
                        editor_camera.y += delta.y / editor_slider.value
                        pan_last = mouse

                elif event.type == pygame.MOUSEWHEEL:
                    if EDITOR_CANVAS.collidepoint(pygame.mouse.get_pos()):
                        world_before = screen_to_world(
                            mouse,
                            editor_camera,
                            editor_slider.value,
                            EDITOR_CANVAS,
                        )

                        editor_slider.set_value(
                            editor_slider.value * (1.18 ** event.y)
                        )

                        world_after = screen_to_world(
                            mouse,
                            editor_camera,
                            editor_slider.value,
                            EDITOR_CANVAS,
                        )
                        editor_camera += world_before - world_after

                elif event.type == pygame.KEYDOWN:
                    active = next(
                        (field for field in fields if field.active),
                        None,
                    )

                    if active is not None and selected is not None:
                        if event.key == pygame.K_BACKSPACE:
                            invalidate_preset_playback()
                            active.text = active.text[:-1]
                        elif event.key == pygame.K_RETURN:
                            active.active = False
                            apply_valid_field_values_live(
                                editable_bodies[selected],
                                fields,
                            )
                            update_fields_from_body(
                                editable_bodies[selected],
                                fields,
                            )
                        elif event.key == pygame.K_TAB:
                            index = fields.index(active)
                            active.active = False
                            fields[(index + 1) % len(fields)].active = True
                        elif event.unicode and event.unicode.isprintable():
                            invalidate_preset_playback()
                            active.text += event.unicode

            else:
                sim_slider.handle_event(event)
                sim_body_scale_slider.handle_event(event)

                if event.type == pygame.KEYDOWN:
                    if event.key == pygame.K_SPACE:
                        paused = not paused
                    elif event.key == pygame.K_r:
                        reset_simulation()
                    elif event.key == pygame.K_e:
                        editable_bodies = [
                            body.clone() for body in initial_bodies
                        ]
                        selected = 0 if editable_bodies else None

                        if selected is None:
                            clear_fields(fields)
                        else:
                            load_fields(editable_bodies[selected], fields)

                        editor_camera, _, _ = camera_anchor_info(editable_bodies)
                        editor_slider.set_value(sim_slider.value)
                        body_scale_slider.value = (
                            sim_body_scale_slider.value
                        )
                        status = (
                            "Back in the editor. Cached playback remains "
                            "available until a body is changed."
                            if preset_is_clean
                            else "Back in the editor using live physics."
                        )
                        mode = "editor"
                    elif event.key == pygame.K_t:
                        trails_enabled = not trails_enabled
                        if not trails_enabled:
                            for body in bodies:
                                body.trail.clear()
                    elif event.key in (
                        pygame.K_PLUS,
                        pygame.K_EQUALS,
                        pygame.K_KP_PLUS,
                    ):
                        maximum_speed = (
                            256 if playback_orbit is not None else 16
                        )
                        speed = min(speed * 2, maximum_speed)
                    elif event.key in (
                        pygame.K_MINUS,
                        pygame.K_KP_MINUS,
                    ):
                        speed = max(speed / 2, 0.125)

                elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                    for button in sim_buttons:
                        if not button.rect.collidepoint(event.pos):
                            continue

                        if button.action == "reset":
                            reset_simulation()
                        elif button.action == "editor":
                            editable_bodies = [
                                body.clone() for body in initial_bodies
                            ]
                            selected = 0 if editable_bodies else None

                            if selected is None:
                                clear_fields(fields)
                            else:
                                load_fields(editable_bodies[selected], fields)

                            editor_camera, _, _ = camera_anchor_info(
                                editable_bodies
                            )
                            editor_slider.set_value(sim_slider.value)
                            body_scale_slider.value = (
                                sim_body_scale_slider.value
                            )
                            status = (
                                "Back in the editor. Cached playback remains "
                                "available until a body is changed."
                                if preset_is_clean
                                else "Back in the editor using live physics."
                            )
                            mode = "editor"
                        elif button.action == "pause":
                            paused = not paused

                elif event.type == pygame.MOUSEWHEEL:
                    sim_slider.set_value(
                        sim_slider.value * (1.18 ** event.y)
                    )

        if mode == "editor":
            if selected is not None:
                apply_valid_field_values_live(
                    editable_bodies[selected],
                    fields,
                )

            draw_editor(
                screen,
                editable_bodies,
                selected,
                fields,
                toolbar_buttons,
                preset_buttons,
                editor_camera,
                editor_slider,
                body_scale_slider,
                status,
                fonts,
                dragging_body,
            )

            if gallery_open:
                draw_system_gallery(screen, fonts)

        else:
            if not paused:
                if playback_orbit is not None:
                    # Cached playback advances through the already-computed
                    # solution, so high speed has no integration penalty.
                    frame_time = base_dt * substeps * speed
                    elapsed += frame_time
                    playback_time = (
                        playback_time + frame_time
                    ) % playback_orbit.duration_years
                    apply_precomputed_state(
                        playback_orbit,
                        playback_time,
                        bodies,
                    )

                else:
                    # Edited/custom systems continue to use real gravity.
                    physics_step_budget += (
                        substeps * speed * physics_accuracy
                    )
                    steps_this_frame = int(physics_step_budget)
                    physics_step_budget -= steps_this_frame
                    accurate_dt = base_dt / physics_accuracy

                    for _ in range(steps_this_frame):
                        leapfrog_step(bodies, accurate_dt)
                        elapsed += accurate_dt

                    trail_counter += 1
                    if trails_enabled and trail_counter % 2 == 0:
                        for body in bodies:
                            body.trail.append(body.position.copy())

            (
                sim_camera,
                followed_index,
                camera_label,
            ) = camera_anchor_info(bodies)
            assert followed_index is not None

            draw_simulation(
                screen,
                bodies,
                sim_camera,
                sim_slider,
                paused,
                trails_enabled,
                elapsed,
                speed,
                initial_energy,
                followed_index,
                camera_label,
                playback_orbit,
                sim_body_scale_slider.value,
                fonts,
                sim_buttons,
            )
            sim_body_scale_slider.draw(
                screen,
                fonts["small"],
                "Body size",
            )

        pygame.display.flip()

    pygame.quit()
    sys.exit()


if __name__ == "__main__":
    main()
