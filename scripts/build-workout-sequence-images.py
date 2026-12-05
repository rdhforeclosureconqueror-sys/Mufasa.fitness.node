"""Generate the exact-exercise instructional strips used by Quick Workout."""
from pathlib import Path

from PIL import Image, ImageDraw

WIDTH, HEIGHT, SCALE = 210, 183, 3
GROUND = 161
ROOT = Path(__file__).resolve().parents[1] / "public" / "workout-visuals" / "phases"
SKIN = "#b27856"
SHIRT = "#36a688"
PANTS = "#305754"
FAR = "#587970"
SHOES = "#eacb77"
EQUIPMENT = "#78938a"


def pose(head, shoulder, hip, knee, ankle, toe, elbow, wrist, *, far_leg=None, far_arm=None):
    return dict(head=head, shoulder=shoulder, hip=hip, leg=(knee, ankle, toe),
                arm=(elbow, wrist), far_leg=far_leg, far_arm=far_arm)


def rail(x, y):
    return [((x - 8, y), (x + 16, y)), ((x + 13, y), (x + 13, GROUND))]


def chair(x, y):
    return [((x - 20, y), (x + 24, y)), ((x - 18, y), (x - 18, y - 42)),
            ((x - 16, y), (x - 16, GROUND)), ((x + 20, y), (x + 20, GROUND))]


def repeat(start, effort, equipment=()):
    return [(start, equipment), (effort, equipment), (start, equipment)]


def draw_panel(draw, data, equipment, offset):
    def xy(point):
        return ((offset + point[0]) * SCALE, point[1] * SCALE)

    def stroke(points, color, width):
        coords = list(map(xy, points))
        draw.line(coords, fill=color, width=width * SCALE, joint="curve")
        for x, y in coords:
            radius = width * SCALE / 2
            draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)

    def disc(point, radius, color):
        x, y = xy(point)
        r = radius * SCALE
        draw.ellipse((x-r, y-r, x+r, y+r), fill=color)

    draw.rounded_rectangle((offset*SCALE+3, 3, (offset+WIDTH)*SCALE-3, HEIGHT*SCALE-3),
                           radius=30, fill="#122822", outline="#37584e", width=3)
    stroke([(26, GROUND), (184, GROUND)], "#4d6a60", 2)
    for prop in equipment:
        stroke(prop, EQUIPMENT, 4)
    hip, shoulder, head = data["hip"], data["shoulder"], data["head"]
    if data["far_leg"]:
        knee, ankle, toe = data["far_leg"]
        stroke([hip, knee, ankle], FAR, 9)
        stroke([ankle, toe], "#ac9d67", 6)
    if data["far_arm"]:
        elbow, wrist = data["far_arm"]
        stroke([shoulder, elbow, wrist], "#78543e", 8)
    knee, ankle, toe = data["leg"]
    stroke([hip, knee, ankle], PANTS, 11)
    stroke([ankle, toe], SHOES, 7)
    stroke([hip, shoulder], SHIRT, 23)
    stroke([shoulder, head], SKIN, 8)
    disc(head, 10, SKIN)
    disc((head[0]-3, head[1]-5), 6, "#261d19")
    elbow, wrist = data["arm"]
    stroke([shoulder, elbow, wrist], SKIN, 8)


sit_to_stand = [
    (pose((75,68),(74,86),(69,123),(115,125),(111,155),(125,158),(101,95),(120,102)), chair(70,131)),
    (pose((112,38),(110,58),(108,101),(112,131),(111,155),(125,158),(112,86),(115,106)), chair(70,131)),
]
mini_rail = rail(144,91)
mini_stand = pose((95,38),(92,58),(89,101),(92,130),(92,155),(106,158),(117,79),(143,89))
mini_lower = pose((97,49),(93,68),(77,109),(99,130),(92,155),(106,158),(117,85),(143,89))
squat_top = pose((97,38),(95,58),(93,101),(96,131),(96,155),(111,158),(111,77),(129,76))
squat_bottom = pose((107,63),(99,81),(78,125),(112,130),(96,155),(111,158),(124,88),(145,83))
bridge_down = pose((58,149),(73,151),(104,151),(127,121),(146,155),(159,158),(86,155),(108,157),
                   far_leg=((120,120),(139,155),(151,158)), far_arm=((85,153),(102,154)))
bridge_up = pose((58,149),(73,151),(111,124),(128,113),(146,155),(159,158),(86,155),(108,157),
                 far_leg=((121,114),(139,155),(151,158)), far_arm=((85,153),(102,154)))
front_rail = [((53,97),(156,97)),((58,97),(58,GROUND)),((151,97),(151,GROUND))]


def front(center, left, right):
    return pose((center,39),(center,60),(center,105),(right-2,131),(right,155),(right+7,158),(center+27,83),(140,95),
                far_leg=((left+2,131),(left,155),(left-6,158)), far_arm=((center-27,83),(70,95)))


def wall_press(close=False):
    foot = 99 if close else 80
    wall = [((155,28),(155,GROUND))]
    start = pose((119,44),(113,63),(foot+12,105),(foot+5,131),(foot,155),(foot+14,158),(130,74),(152,81))
    effort = pose((138,48),(128,66),(foot+20,106),(foot+9,132),(foot,155),(foot+14,158),(120,89),(152,81))
    return repeat(start, effort, wall)


heel_rail = rail(143,91)
heel_down = pose((91,38),(89,58),(87,101),(90,128),(91,155),(105,158),(114,79),(141,89))
heel_up = pose((96,32),(93,52),(93,94),(96,122),(98,145),(105,158),(116,75),(141,89))
seat_heel_down = pose((87,69),(84,88),(80,126),(116,128),(117,155),(132,158),(105,104),(111,125))
seat_heel_up = pose((87,69),(84,88),(80,126),(116,128),(122,146),(132,158),(105,104),(111,125))
press_frame = [((36,107),(60,144),(95,144)), ((57,144),(52,GROUND)), ((86,144),(91,GROUND)),
               ((107,130),(163,79)), ((118,130),(140,109)), ((147,102),(163,87))]
press_bent = pose((42,103),(55,117),(82,136),(105,98),(124,118),(130,109),(67,133),(87,139))
press_out = pose((42,103),(55,117),(82,136),(117,118),(154,95),(158,85),(67,133),(87,139))
row_frame = [((51,133),(104,133)),((65,133),(65,152)),((152,111),(177,111)),
             ((176,67),(176,157)),((174,95),(174,123))]
row_reach = pose((78,73),(77,91),(75,124),(111,130),(146,121),(153,113),(107,100),(135,107))
row_pull = pose((78,73),(77,91),(75,124),(111,130),(146,121),(153,113),(61,111),(96,107))
bench_frame = [((89,119),(160,119)),((102,119),(102,GROUND)),((153,119),(153,GROUND))]
dumbbell_down = bench_frame + [((114,139),(133,139)),((114,135),(114,143)),((133,135),(133,143))]
dumbbell_up = bench_frame + [((101,112),(119,112)),((101,108),(101,116)),((119,108),(119,116))]
bench_reach = pose((139,67),(121,80),(83,88),(69,129),(64,155),(79,158),(123,111),(123,135),
                   far_leg=((101,114),(119,115),(126,115)), far_arm=((143,99),(151,116)))
bench_pull = pose((139,67),(121,80),(83,88),(69,129),(64,155),(79,158),(94,87),(109,108),
                  far_leg=((101,114),(119,115),(126,115)), far_arm=((143,99),(151,116)))
blade_relax = pose((106,39),(105,59),(101,107),(105,132),(107,155),(120,158),(105,83),(110,104))
blade_squeeze = pose((106,39),(100,59),(101,107),(105,132),(107,155),(120,158),(96,83),(106,104))
elbow_in = pose((104,39),(101,59),(101,107),(105,132),(107,155),(120,158),(105,89),(129,87))
elbow_back = pose((104,39),(101,59),(101,107),(105,132),(107,155),(120,158),(86,88),(111,91))
bike = [((63,105),(115,105),(103,139),(63,105)),((103,139),(145,99)),
        ((145,99),(141,86),(154,86)),((55,105),(71,105)),
        ((75,139),(145,139)),((75,139),(58,GROUND)),((145,139),(158,GROUND))]
bike_low = pose((113,57),(102,73),(64,99),(96,112),(108,145),(120,148),(130,81),(150,86),
                far_leg=((111,107),(104,127),(115,127)), far_arm=((128,79),(149,85)))
bike_high = {**bike_low, "leg": bike_low["far_leg"], "far_leg": bike_low["leg"]}
walk_a = pose((96,38),(93,58),(92,101),(113,129),(128,154),(142,158),(82,81),(75,102),
              far_leg=((76,128),(65,153),(77,158)), far_arm=((108,77),(124,93)))
walk_b = pose((97,35),(94,55),(92,98),(93,128),(96,155),(109,158),(96,82),(98,103),
              far_leg=((106,123),(90,145),(102,151)), far_arm=((92,80),(92,102)))
walk_c = {**walk_a, "leg": walk_a["far_leg"], "far_leg": walk_a["leg"],
          "arm": walk_a["far_arm"], "far_arm": walk_a["arm"]}

SEQUENCES = {
    "leg_press": repeat(press_bent, press_out, press_frame),
    "chair_stand": [*sit_to_stand, sit_to_stand[0]],
    "mini_squat": repeat(mini_stand, mini_lower, mini_rail),
    "bodyweight_squat": repeat(squat_top, squat_bottom),
    "glute_bridge": repeat(bridge_down, bridge_up),
    "weight_shift": [(front(x, 77, 130), front_rail) for x in (103, 82, 124)],
    "side_step": [(front(100, 86, 115), front_rail), (front(110, 86, 149), front_rail),
                  (front(130, 115, 149), front_rail)],
    "heel_raise": repeat(heel_down, heel_up, heel_rail),
    "seated_heel_raise": repeat(seat_heel_down, seat_heel_up, chair(81,134)),
    "wall_press": wall_press(),
    "wall_press_close": wall_press(close=True),
    "cable_row": [(data, row_frame + [(data["arm"][-1], (173, 115))]) for data in (row_reach, row_pull, row_reach)],
    "bench_row": [(bench_reach, dumbbell_down), (bench_pull, dumbbell_up), (bench_reach, dumbbell_down)],
    "shoulder_blade_squeeze": repeat(blade_relax, blade_squeeze),
    "elbow_pullback": repeat(elbow_in, elbow_back),
    "stationary_bike": repeat(bike_low, bike_high, bike),
    "easy_walk": [(data, ()) for data in (walk_a, walk_b, walk_c)],
}

if __name__ == "__main__":
    ROOT.mkdir(parents=True, exist_ok=True)
    for movement, phases in SEQUENCES.items():
        image = Image.new("RGB", (3 * WIDTH * SCALE, HEIGHT * SCALE), "#0b1a17")
        draw = ImageDraw.Draw(image)
        for index, (body, equipment) in enumerate(phases):
            draw_panel(draw, body, equipment, index * WIDTH)
        image.resize((3 * WIDTH, HEIGHT), Image.Resampling.LANCZOS).save(ROOT / f"{movement}.webp", quality=88)
