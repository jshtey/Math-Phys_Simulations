
"""
2D N-body gravity simulation.

Units:
    distance = astronomical units (AU)
    time     = years
    mass     = solar masses

In these units, G = 4*pi^2, so an Earth-like planet at 1 AU has a
circular speed of about 2*pi AU/year.

Controls:
    SPACE       pause / resume
    R           reset the solar system
    T           toggle trails
    + / =       speed up time
    -           slow down time
    LEFT CLICK  add an Earth-mass planet at the cursor
    ESC         quit

Install:
    pip install pygame

Run:
    python gravity_sim.py
"""

from __future__ import annotations

from dataclasses import dataclass, field
from collections import deque
import math
import random
import sys

import pygame
from pygame.math import Vector2


WIDTH, HEIGHT = 1100, 800
FPS = 60

# Physics units: AU, years, solar masses
G = 4.0 * math.pi**2
SOFTENING = 1.0e-5
EARTH_MASS = 3.003e-6  # solar masses

# Display
PIXELS_PER_AU = 45.0
BACKGROUND = (7, 9, 18)
TEXT_COLOR = (225, 230, 240)
TRAIL_LENGTH = 1200


@dataclass
class Body:
    name: str
    mass: float
    position: Vector2
    velocity: Vector2
    radius_px: int
    color: tuple[int, int, int]
    trail: deque[Vector2] = field(
        default_factory=lambda: deque(maxlen=TRAIL_LENGTH)
    )

    def copy_position_to_trail(self) -> None:
        self.trail.append(self.position.copy())


def all_accelerations(bodies: list[Body]) -> list[Vector2]:
    """
    Sum every pairwise gravitational interaction.

    Each pair (i, j) is calculated only once. The two bodies receive
    opposite force contributions, as required by Newton's third law.
    """
    accelerations = [Vector2() for _ in bodies]

    for i in range(len(bodies)):
        for j in range(i + 1, len(bodies)):
            displacement = bodies[j].position - bodies[i].position
            distance_squared = displacement.length_squared() + SOFTENING**2
            inverse_distance_cubed = distance_squared ** -1.5
            gravity_vector = G * displacement * inverse_distance_cubed

            # F_ij / m_i = G m_j (r_j-r_i) / |r_j-r_i|^3
            accelerations[i] += bodies[j].mass * gravity_vector

            # F_ji / m_j = -G m_i (r_j-r_i) / |r_j-r_i|^3
            accelerations[j] -= bodies[i].mass * gravity_vector

    return accelerations


def leapfrog_step(bodies: list[Body], dt: float) -> None:
    """
    Advance the system one timestep with kick-drift-kick leapfrog.

    This is much more stable for orbital motion than forward Euler.
    """
    accelerations = all_accelerations(bodies)

    # Half kick, then full drift
    for body, acceleration in zip(bodies, accelerations):
        body.velocity += 0.5 * acceleration * dt
        body.position += body.velocity * dt

    # Recompute gravity after the bodies have moved
    new_accelerations = all_accelerations(bodies)

    # Second half kick
    for body, acceleration in zip(bodies, new_accelerations):
        body.velocity += 0.5 * acceleration * dt


def total_energy(bodies: list[Body]) -> float:
    kinetic = sum(
        0.5 * body.mass * body.velocity.length_squared()
        for body in bodies
    )

    potential = 0.0
    for i in range(len(bodies)):
        for j in range(i + 1, len(bodies)):
            distance_squared = (
                bodies[j].position - bodies[i].position
            ).length_squared()
            softened_distance = math.sqrt(distance_squared + SOFTENING**2)
            potential -= (
                G * bodies[i].mass * bodies[j].mass / softened_distance
            )

    return kinetic + potential


def center_of_mass(bodies: list[Body]) -> Vector2:
    total_mass = sum(body.mass for body in bodies)
    if total_mass == 0:
        return Vector2()
    return sum(
        (body.mass * body.position for body in bodies),
        Vector2(),
    ) / total_mass


def system_momentum_velocity(bodies: list[Body]) -> Vector2:
    total_mass = sum(body.mass for body in bodies)
    if total_mass == 0:
        return Vector2()
    return sum(
        (body.mass * body.velocity for body in bodies),
        Vector2(),
    ) / total_mass


def remove_center_of_mass_drift(bodies: list[Body]) -> None:
    """Shift the initial system so its center of mass stays near the origin."""
    com = center_of_mass(bodies)
    bulk_velocity = system_momentum_velocity(bodies)

    for body in bodies:
        body.position -= com
        body.velocity -= bulk_velocity


def circular_velocity(radius: float, central_mass: float = 1.0) -> float:
    return math.sqrt(G * central_mass / radius)


def make_solar_system() -> list[Body]:
    sun = Body(
        name="Sun",
        mass=1.0,
        position=Vector2(0.0, 0.0),
        velocity=Vector2(0.0, 0.0),
        radius_px=13,
        color=(255, 208, 75),
    )

    earth = Body(
        name="Earth",
        mass=3.003e-6,
        position=Vector2(1.0, 0.0),
        velocity=Vector2(0.0, circular_velocity(1.0)),
        radius_px=6,
        color=(80, 150, 255),
    )

    mars = Body(
        name="Mars",
        mass=3.227e-7,
        position=Vector2(1.524, 0.0),
        velocity=Vector2(0.0, circular_velocity(1.524)),
        radius_px=5,
        color=(220, 100, 65),
    )

    jupiter = Body(
        name="Jupiter",
        mass=9.545e-4,
        position=Vector2(5.203, 0.0),
        velocity=Vector2(0.0, circular_velocity(5.203)),
        radius_px=9,
        color=(218, 178, 125),
    )

    bodies = [sun, earth, mars, jupiter]
    remove_center_of_mass_drift(bodies)
    return bodies


def world_to_screen(position: Vector2, camera: Vector2) -> tuple[int, int]:
    x = WIDTH / 2 + (position.x - camera.x) * PIXELS_PER_AU
    y = HEIGHT / 2 - (position.y - camera.y) * PIXELS_PER_AU
    return int(x), int(y)


def screen_to_world(position: tuple[int, int], camera: Vector2) -> Vector2:
    x = (position[0] - WIDTH / 2) / PIXELS_PER_AU + camera.x
    y = -(position[1] - HEIGHT / 2) / PIXELS_PER_AU + camera.y
    return Vector2(x, y)


def add_planet_at_cursor(
    bodies: list[Body],
    world_position: Vector2,
    mass_in_earths: float,
) -> None:
    """
    Add a planet with the selected mass and an approximately circular
    tangential velocity around the most massive body.
    """
    central = max(bodies, key=lambda body: body.mass)
    radial = world_position - central.position
    radius = radial.length()

    if radius < 0.15:
        return

    tangent = Vector2(-radial.y, radial.x).normalize()
    speed = circular_velocity(radius, central.mass)
    velocity = central.velocity + tangent * speed

    palette = [
        (170, 115, 255),
        (90, 225, 180),
        (255, 125, 180),
        (240, 225, 105),
        (100, 210, 245),
    ]

    marker_radius = max(
        4,
        min(14, round(5 * mass_in_earths ** (1.0 / 3.0))),
    )

    bodies.append(
        Body(
            name=f"Planet {len(bodies)}",
            mass=mass_in_earths * EARTH_MASS,
            position=world_position,
            velocity=velocity,
            radius_px=marker_radius,
            color=random.choice(palette),
        )
    )


def draw_trails(
    screen: pygame.Surface,
    bodies: list[Body],
    camera: Vector2,
) -> None:
    for body in bodies:
        if len(body.trail) < 2:
            continue

        points = [
            world_to_screen(position, camera)
            for position in body.trail
        ]

        # pygame raises if fewer than two visible points are supplied.
        if len(points) >= 2:
            pygame.draw.lines(screen, body.color, False, points, 1)


def draw_bodies(
    screen: pygame.Surface,
    bodies: list[Body],
    camera: Vector2,
    font: pygame.font.Font,
) -> None:
    for body in bodies:
        screen_position = world_to_screen(body.position, camera)

        pygame.draw.circle(
            screen,
            body.color,
            screen_position,
            body.radius_px,
        )

        if body.radius_px >= 8:
            glow = pygame.Surface((50, 50), pygame.SRCALPHA)
            pygame.draw.circle(
                glow,
                (*body.color, 45),
                (25, 25),
                body.radius_px + 8,
            )
            screen.blit(
                glow,
                (screen_position[0] - 25, screen_position[1] - 25),
            )

        label = font.render(body.name, True, body.color)
        screen.blit(
            label,
            (screen_position[0] + body.radius_px + 4,
             screen_position[1] - body.radius_px - 4),
        )


def draw_hud(
    screen: pygame.Surface,
    font: pygame.font.Font,
    small_font: pygame.font.Font,
    paused: bool,
    time_scale: float,
    elapsed_years: float,
    bodies: list[Body],
    initial_energy: float,
    selected_mass_earths: float,
) -> None:
    current_energy = total_energy(bodies)
    if initial_energy != 0:
        relative_error = (current_energy - initial_energy) / abs(initial_energy)
    else:
        relative_error = 0.0

    lines = [
        f"{'PAUSED' if paused else 'RUNNING'}",
        f"Bodies: {len(bodies)}",
        f"Elapsed: {elapsed_years:.2f} years",
        f"Speed: {time_scale:.2f}x",
        f"New planet mass: {selected_mass_earths:g} Earth masses",
        f"Relative energy drift: {relative_error:+.2e}",
    ]

    y = 18
    for line in lines:
        surface = font.render(line, True, TEXT_COLOR)
        screen.blit(surface, (18, y))
        y += 25

    controls = (
        "SPACE pause   R reset   T trails   +/- speed   "
        "[/] planet mass   left-click add planet   ESC quit"
    )
    surface = small_font.render(controls, True, (170, 178, 195))
    screen.blit(surface, (18, HEIGHT - 28))


def main() -> None:
    pygame.init()
    pygame.display.set_caption("2D N-Body Gravity Simulation")

    screen = pygame.display.set_mode((WIDTH, HEIGHT))
    clock = pygame.time.Clock()
    font = pygame.font.SysFont("consolas", 18)
    small_font = pygame.font.SysFont("consolas", 14)

    bodies = make_solar_system()
    initial_energy = total_energy(bodies)

    paused = False
    trails_enabled = True
    running = True

    elapsed_years = 0.0
    time_scale = 1.0
    selected_mass_earths = 1.0

    # One real-time second advances roughly 0.49 simulated years at 1x.
    base_dt = 1.0 / 365.25 / 4.0
    base_substeps = 12
    trail_counter = 0

    while running:
        clock.tick(FPS)

        for event in pygame.event.get():
            if event.type == pygame.QUIT:
                running = False

            elif event.type == pygame.KEYDOWN:
                if event.key == pygame.K_ESCAPE:
                    running = False

                elif event.key == pygame.K_SPACE:
                    paused = not paused

                elif event.key == pygame.K_r:
                    bodies = make_solar_system()
                    initial_energy = total_energy(bodies)
                    elapsed_years = 0.0
                    trail_counter = 0

                elif event.key == pygame.K_t:
                    trails_enabled = not trails_enabled
                    if not trails_enabled:
                        for body in bodies:
                            body.trail.clear()

                elif event.key in (pygame.K_PLUS, pygame.K_EQUALS, pygame.K_KP_PLUS):
                    time_scale = min(time_scale * 2.0, 16.0)

                elif event.key in (pygame.K_MINUS, pygame.K_KP_MINUS):
                    time_scale = max(time_scale / 2.0, 0.125)

                elif event.key == pygame.K_LEFTBRACKET:
                    selected_mass_earths = max(
                        selected_mass_earths / 2.0,
                        0.001,
                    )

                elif event.key == pygame.K_RIGHTBRACKET:
                    selected_mass_earths = min(
                        selected_mass_earths * 2.0,
                        10000.0,
                    )

            elif event.type == pygame.MOUSEBUTTONDOWN and event.button == 1:
                camera = center_of_mass(bodies)
                world_position = screen_to_world(event.pos, camera)
                add_planet_at_cursor(
                    bodies,
                    world_position,
                    selected_mass_earths,
                )
                initial_energy = total_energy(bodies)

        if not paused:
            # Faster means more steps, never longer ones than at 1x.
            more = max(1, int(time_scale))
            dt = base_dt * time_scale / more
            for _ in range(base_substeps * more):
                leapfrog_step(bodies, dt)
                elapsed_years += dt

            trail_counter += 1
            if trails_enabled and trail_counter % 2 == 0:
                for body in bodies:
                    body.copy_position_to_trail()

        camera = center_of_mass(bodies)

        screen.fill(BACKGROUND)

        # Reference axes through the center of mass
        center = world_to_screen(camera, camera)
        pygame.draw.line(
            screen, (22, 28, 45), (0, center[1]), (WIDTH, center[1]), 1
        )
        pygame.draw.line(
            screen, (22, 28, 45), (center[0], 0), (center[0], HEIGHT), 1
        )

        if trails_enabled:
            draw_trails(screen, bodies, camera)

        draw_bodies(screen, bodies, camera, small_font)
        draw_hud(
            screen,
            font,
            small_font,
            paused,
            time_scale,
            elapsed_years,
            bodies,
            initial_energy,
            selected_mass_earths,
        )

        pygame.display.flip()

    pygame.quit()
    sys.exit()


if __name__ == "__main__":
    main()
