# Yūgen: attack catalogue

Seven attacks for each of 14 weapons. L1–L4 are light, H1 opens a heavy, H2 ends a combo, C is the full charge.
Each entry runs in order: start · feet and body · path · rhythm · trail and air · contact · the opponent · recovery.
The movement data is in `src/combat/choreo.ts`; damage, reach and timing stay in `data.ts` and `arsenal.ts`.

**The fighter's layer.** *Samurai*: wide, rooted, stamps his weight into the ground. *Ninja*: low and springy, leaves the ground on the cut and leans far past the hips. *Old Master*: upright and narrow, small steps, the free hand resting behind his back.

**How a blow is built** (`pose.ts`). Feet and hips set off first, the chest follows, then the hands, and the point arrives last. A planted foot keeps its spot in the world until the body has gone on without it, then steps. Both hands must reach the shaft: the left slides along it (`HANDS` in `choreo.ts`), and failing that the weapon comes in. The end of a blow is held until the next may begin, so a combo starts from where the last cut finished.

**Direction.** The first light attack answers the movement keys: closing in, falling back, left or right each has its own cut, and so does cutting out of a dodge.

## Katana · 刀
Stance: right foot forward, tip at the throat. Guard: blade slanted across, hips sunk. Recovery: the blade is flicked clean to the right, then returns to centre.
- **L1 Falling Leaf.** Sword at the right shoulder, weight on the rear foot. The left foot passes through and the hips turn with it. The edge falls from shoulder to opposite hip, one even breath. A thin pale ribbon; the air barely stirs. A streak of light along the cut. The opponent's shoulders roll with it, half a step lost. The low blade is already chambered for L2.
- **L2 Returning Wind.** From the left hip, right foot crossing in front. The hips unwind and the feet open. A level cut from left to right at chest height, quicker than the first. A flat ribbon. Sparks run sideways off the contact. The opponent is turned the other way. The blade stops at the right, rising of its own accord overhead.
- **L3 Splitting Bamboo.** Heels together, tall, sword above the crown. The right foot slides out long and the body drops behind it. The edge falls down the centre line: a pause, then a snap. A narrow vertical ribbon. Contact is a single bright line. The head and chest are knocked down. The point settles at the throat again.
- **L4 Quiet Thrust.** Hilt at the right hip, body side-on. The front foot shoots forward, the back leg locks straight. The point travels in one line, the fastest of the four. Barely a trail. A pinpoint flash. The opponent folds round the point. The hips pull the blade straight back out.
- **H1 Mountain Gate.** The front knee lifts, the sword hangs down the back. The foot stamps and the hips fall. The blade passes from behind the head to below the knee; a long gather, then instant. A broad blue ribbon, dust at the foot. The world stops for a beat. The opponent is driven down into the knees. The fighter holds low, then rises behind the blade.
- **H2 Open Sky.** Coiled to the right until the back shows. The rear leg sweeps through a wide arc. One level cut with the whole body behind it, accelerating to the end. A crescent of air leaves the edge. A wide streak and sparks. The opponent is spun by the shoulder. The turn is let run out into the flick.
- **C One Breath.** Sunk low, sword drawn back at the left hip as if sheathed, utterly still. The rear leg fires and the fighter crosses the gap in a single stride. The draw cuts from hip to far right. Silence, then everything at once. A flat pressure crescent races ahead. White line, long freeze. The opponent is lifted and thrown. The fighter stays extended, back leg straight, before the slow flick.

## Wakizashi · 脇差
Stance: side-on, short blade low in front, on the balls of the feet. Guard: blade upright near the face, body slipped aside. Recovery: a full roll of the wrist as the feet switch.
- **L1 Rising Swallow.** Crouched left with the blade across the hip. The right foot skips in. A cut rises from hip to right shoulder, light and quick. A short green curl of trail. A small bright nick. The chin and chest are tipped up. The raised hand is the start of L2.
- **L2 Swallow Turns.** On the toes, blade at the right ear. The feet switch in place and the hips slip left. The cut drops to the left hip with no pause after L1. The two trails make a loop. Sparks fall with it. The opponent dips to one side. The body has already coiled left.
- **L3 Quick Pivot.** Back half turned to the opponent. The left foot pivots and the right swings behind it. A level backhand whipped out by the turn. A flat, tight ribbon. A crisp streak. The opponent is turned about. The fighter ends outside their line.
- **L4 Needle Step.** Knees bent, elbow behind the ribs. A long low step, head ducked beneath the arm. The point is driven up under the guard, one hard beat. A short straight trail. A pinpoint spark. The opponent bends over it. The front foot springs back.
- **H1 Low Wheel.** Almost kneeling, wound to the right. A full turn on the front foot at knee height. The blade is carried round by the spin, slow to start and blurred at the end. A ring of green light close to the ground. Sparks fly along the circle. The opponent's body is spun after it. The fighter rises out of the turn.
- **H2 Flying Needle.** Low and drawn back like a runner. Both feet leave the ground. The thrust lands before the feet do. A long straight streak. A hard bright point. The opponent is folded and carried back. A light landing and wrist roll.
- **C Three Swallows.** Crouched with the blade over the opposite shoulder, heel lifted, quivering. The fighter springs into a turning leap. The short blade cuts a rising ring through the full circle. Tight wind, sudden release. Green crescent and spinning motes. A crossing flash and a held beat. The opponent is lifted and turned in the air. The fighter lands low with the feet crossed.

## Tanto · 短刀
Stance: crouched, blade reversed along the forearm, empty hand forward. Guard: forearms crossed high. Recovery: a hop back out of reach, blade hidden.
- **L1 Hook.** Fist at the right ear. A lead-foot skip and a boxer's turn of the hip. The reversed edge is dragged across as an elbow would be; the shortest beat in the game. A small pink hook of light. A quick prick of sparks. The head snaps aside. The fist finishes at the left shoulder.
- **L2 Answer.** From the left shoulder, weight on the left foot. The hips shift right without a step. The blade goes back along the same line. A mirrored hook, almost overlapping the first. Two sparks read as one. The head snaps back. The hand climbs overhead.
- **L3 Nail.** Up on the toes, fist high. The body drops, knees bending together. The point is hammered down at the collarbone. A short straight fall of light. A hard bright dot. The shoulder is pushed down. The fighter is left crouched, under any reply.
- **L4 Under the Ribs.** Deep and slipped to the right, below eye level. The left foot steps outside the opponent's. The point travels upward from the knee to the chest. A small rising arc. A tight upward spray. The opponent is stood up straight. The fighter drifts out to the side.
- **H1 Falling Nail.** Knees drawn up, both feet off the ground. The body falls behind the fist. The blade is planted from above; the hang is long and the drop short. A vertical pink streak. A bright star and a stop. The opponent buckles. The fighter lands on one knee and hops away.
- **H2 Around the Back.** Coiled right, chin down. A full pivot past the opponent's shoulder. The reversed edge is drawn round behind it. A circle barely wider than the body. Sparks wrap round the target. The opponent is spun on the spot. The fighter unwinds facing them again.
- **C Vanishing Point.** On one knee, blade behind the back, only the free hand showing. A spring as high as the opponent's chest, turning in the air. The point comes down with the whole fall. Nothing, then a flash. A trail like a closing eye. A white star and a pressure ring. The opponent is driven to the ground. The fighter kneels where they stood.

## Naginata · 薙刀
Stance: broad, blade low and ahead. Guard: shaft slanted, blade high. Recovery: the pole turns once round the body.
- **L1 River Bend.** Shaft behind the right hip, feet wide. The hips slide from the right foot to the left. A level sweep through half a circle, smooth and unhurried. A long amber arc. A line of sparks thrown sideways. The opponent is pushed across. The blade ends low at the left.
- **L2 Heron Strikes.** Side-on, the shaft drawn back past the rear hip, hands far apart. The front foot shoots out and the hips square up behind it. The pole runs out through the front hand to its full length, one straight line. A short straight trail. A single bright point. The opponent folds round it. The hands slide apart again as the pole comes back.
- **L3 Reed Cutter.** Balanced tall, blade behind the head. The raised foot steps down hard. A straight chop, slow up and quick down. A narrow vertical ribbon, a puff at the foot. A clean flash. The opponent is bowed forward. The blade rests a hand above the stone.
- **L4 Shallow Water.** Sunk onto the right leg, left leg out straight. The weight moves across, low the whole way. The blade skims at shin height. A flat arc close to the ground, dust behind it. Low sparks. The legs are taken sideways. The hips rise and bring the pole round.
- **H1 Wide Moon.** Back turned, blade trailing. A full turn led by the hips. The blade draws three-quarters of a circle at chest height, gathering pace. A great amber crescent and moving air. Ten long sparks torn sideways. The opponent is thrown round. The pole continues once about the shoulders.
- **H2 Waterfall Reversed.** Crouched, the blade nearly behind the heels, scraping stone. The legs drive up into a small jump. The blade tears upward. Friction sparks, then a tall ribbon. A rising burst. The opponent leaves the ground. The fighter lands with the pole upright.
- **C Eye of the Storm.** One knee raised, the pole wheeling overhead, faster and faster. The foot comes down and the body turns through a full circle. The blade is let out to its whole length. Steady rotation, then one huge beat. A ring of wind and dust all round. A long freeze. The opponent is swept off the feet. The wheel slows round the fighter's back.

## Bo Staff · 棒
Stance: staff slanted before the body, weight even. Guard: staff level at the brow. Recovery: the staff spins once in front.
- **L1 First Turn.** Staff at the right shoulder. A short step with the left foot. The tip falls to the left; easy and round. A soft gold arc. A dull knock and pale splinters. The opponent rocks aside. The falling tip lifts the butt.
- **L2 Second Turn.** Tip down at the left. The right hip pushes through. The butt end swings up from below, on the half beat after L1. A shorter arc on the other side. A knock under the guard. The chin goes up. The staff lies along the arm, ready to slide.
- **L3 Straight Road.** Staff level at the waist. A long front-foot slide. The tip is driven out and back like a piston. A thin straight trail. A round flash. The opponent folds. The staff draws back through the hands.
- **L4 Sweeping the Yard.** Deep on the right leg. The hips circle low. The tip runs across at the ankles. A low arc and grit. A knock at the shin. The feet go sideways. The fighter rises with the staff turning.
- **H1 Temple Bell.** Staff wheeled once from front to back. A knee lifts, then stamps. The staff falls from straight behind. The wheel sets the rhythm: round, round, strike. A gold wheel, then a line. Cracked dust at the foot. The opponent is beaten down. The rebound carries the staff up.
- **H2 Eight Directions.** Wound right, staff behind the back. A full turn on the left foot. The far end sweeps the whole circle. Even and accelerating. A flat gold ring. Long sideways splinters. The opponent is spun away. The turn ends in the twirl.
- **C Pillar of Heaven.** The staff becomes a wheel in front of the chest. The fighter leaps over it. It comes down with the full weight of the fall. A hum, then a crash. A golden wheel broken by a vertical bar. Cracks spread, a ring of dust. The opponent is flattened to the knees. The fighter pushes off the grounded staff to stand.

## Kusarigama · 鎖鎌
Stance: sickle upright at the right, the weight turning beside the left hand. Guard: chain hand low, sickle hooked across. Recovery: the left arm reels the chain in, hand over shoulder.
- **L1 Viper.** Left arm back, right foot planted. The left side steps through as if bowling. The weight flies straight and stops dead at its full length. A thin violet line. A ring and a rattle. The opponent jolts back. The arm pulls and the chain folds home.
- **L2 Harvest.** Sickle above the right ear. A long step up the line of the chain. The hooked blade falls inward. A small curved trail. A sharp clip. The opponent is dragged down and across. The body is close, the hip turned.
- **L3 Gleaning.** Sickle at the left hip, knees bent. The feet cross and open. The hook is pulled back to the right. A flat hook of light. Sparks follow the pull. The opponent turns after it. The left hand has already let out chain.
- **L4 Scythe of Links.** Left arm across the chest. The body leans away from the chain to balance it. The weight sweeps from right to left. A broad violet arc. Rattling sparks. The opponent is knocked across. The chain wraps back to the hand.
- **H1 Angler.** Leaning back, weight circling overhead. A stamp and a throw from the shoulder. The chain goes out to its limit, then the whole body hauls. Out is quick, back is slow and heavy. A long violet spear. A ring closing inward. The opponent is pulled toward the fighter. The fighter ends leaning back on the heels.
- **H2 Circle of Iron.** Coiled right. A full turn beneath the chain. The weight travels round at chest height. It starts slack and ends taut. A violet ring. Links burst with light. The opponent is dragged round. The chain falls to the hand.
- **C Dragon's Tail.** Low, sickle back, the weight circling overhead, faster and faster. The body spins underneath it. Chain and sickle sweep nearly the whole circle together. A rising whirr, then a crack. A wide violet crescent and wind. A double flash. The opponent is hooked and hauled in. The fighter sinks low as the chain settles.

## Dual Ninjato · 双忍刀
Stance: both blades up, one ahead, weight bouncing. Guard: blades crossed. Recovery: the blades cross and part.
- **L1 Right Rain.** Right blade high, left guarding. A hop onto the left foot. The right hand cuts down across. A slim cyan slash. One arm of a cross. The shoulder drops. The left blade is already up.
- **L2 Left Rain.** Mirror image, and faster. The feet switch in the air. The left hand cuts down across. The second slash completes the cross. The other shoulder drops. The body sinks behind the right blade.
- **L3 Between Drops.** Low, right elbow back. A deep lunge, left blade held behind like a rudder. The right point goes in beneath the ribs. A short line. A small star. The opponent folds. The arms cross in front of the chest.
- **L4 Parting Curtain.** Arms crossed, feet together. A step out to both sides at once. Both blades open outward. Two mirrored arcs. A cross of light. The chest is thrown open. The fighter stands wide, arms like wings.
- **H1 Twin Falls.** Both blades overhead, knees drawn up. A jump straight in. Both fall together. A hang, then a double beat. Two parallel streaks. A bright cross. The opponent is hammered down. A low landing, blades by the ankles.
- **H2 Cyclone.** Blades trailing to the right. A full turn on the ball of the foot. One blade follows the other round. Two hits of the eye, one blow. Two stacked rings. A cross of sparks. The opponent is spun off. The blades cross to a stop.
- **C Thousand Feathers.** Arms spread like wings, chest down, heels up. A spinning leap forward. Both blades cut the whole circle, one high and one low. Stillness, then a blur. A cyan crescent and scattered light. A double star, held. The opponent is lifted, turning. The fighter lands crouched, blades crossed behind.

## Yari · 槍
Stance: side-on and long, spear level at the hip. Guard: shaft raised steeply, body behind it. Recovery: the spear slides back through the hands while the feet retreat.
- **L1 First Question.** Side-on, rear hand at the hip. The front foot slides a hand's width. The point goes straight out and back. A needle of green. A dot of light. The opponent flinches back. The hands stay low.
- **L2 Second Question.** No withdrawal of the feet; the hips drop. The point dips to the thigh, half a beat after the first. A second needle beneath it. A low spark. The opponent bends. The body gathers onto the back leg.
- **L3 Answer.** Shaft high beside the cheek. The rear foot passes to the front in a full stride. The point rises to the throat. The longest of the three. A straight, bright trail. A sharp star. The opponent is stood off. The spear is left far out to one side.
- **L4 Turning Aside.** Spear out at the right, weight back. The feet step sideways off the line. The shaft slaps across from right to left. A flat, short arc. Scattered sparks. The opponent is moved off balance. The point swings back onto the line.
- **H1 Through the Gate.** Sitting deep on the back leg, spear drawn to its butt. The body launches in a full lunge, chest nearly level. The point carries everything in a single line. A long gather, one beat. A spear of light and parted air. A bright star and a freeze. The opponent is carried backward. The fighter withdraws in two careful steps.
- **H2 Felled Pine.** Spear upright behind the head, front knee lifted. The foot stamps. The whole length falls flat. Slow, then whipping. A tall ribbon and dust. A line of sparks. The opponent is beaten down. The bouncing shaft is caught at the hip.
- **C Heaven's Needle.** Nearly sitting, spear drawn far behind, the free line of the body aimed at the target. A leap from the rear leg. The point arrives first, the body stretched behind it. Absolute quiet, then distance vanishes. Rings of air open along the thrust. A star and a long freeze. The opponent is thrown straight back. The fighter lands in a split stance and slides the spear home.

## Kanabo · 金棒
Stance: club on the right shoulder, feet wide. Guard: club upright, braced with both arms. Recovery: the head drops to the stone, then is heaved back to the shoulder.
- **L1 Ox Turns.** Club behind the right hip. The left foot stamps and the hips lead by a clear beat. The iron follows from right to left at the ribs. A thick orange smear. Grit bursts from the contact. The opponent is shoved bodily. The weight pulls the fighter half a step round.
- **L2 Ox Returns.** Dragged past the left hip. The right foot stamps to stop it and send it back. A rising backhand. Heavier still. A second smear. Iron sparks. The opponent is knocked the other way. The club climbs above the head.
- **L3 Mallet.** Feet square, club behind the crown. The knees give way together. It drops like a post. Short lift, dead fall. A blunt vertical smear, a puff of dust. A flat flash. The opponent sags. The head rests on the stone.
- **L4 Uprooting.** Club dragging behind the right heel, spitting sparks. The legs lift, not the arms. It swings from the ground to above the head. Reluctant, then unstoppable. Sparks, then a rising smear. A burst upward. The opponent is hoisted. The club falls to the shoulder.
- **H1 Earthbreaker.** The knee climbs, the club hangs down the back. A stamp, and the body folds over the blow. The iron buries itself in front of the feet. A long lift and a sudden end. A dust ring and cracks. The heaviest pause. The opponent is crushed low. The fighter pulls it free with the hips.
- **H2 Ox Cart.** Wound until the back faces the opponent. A full stamping turn. The club goes round almost level. It gathers like a wheel downhill. An orange ring and dragged air. Grit and sparks. The opponent is batted away. Two staggering steps before the shoulder.
- **C Demon's Gate.** Feet planted very wide, the club raised in both hands and held, trembling. The fighter leaves the ground just enough to fall. The club lands with everything. Long strain, then thunder. A column of orange light. Cracks, two dust rings, a camera jolt. The opponent is thrown up from the floor. The fighter stays bent over the crater, then heaves.

## Jitte · 十手
Stance: upright, side-on, iron raised like a pointer. Guard: iron vertical, free hand behind it. Recovery: iron drawn back to the chest, a small bow of the wrist.
- **L1 Halt.** Heel lifted, iron at the ribs. A short gliding step, spine straight. A poke to the chest, exact and dry. A dot of gold. Four short sparks. The opponent stops. The arm does not drop.
- **L2 Knuckles.** Iron above the ear. No step; the weight only settles. A rap straight down on the hands. A tiny vertical trail. A dry clack. The guard is knocked down. The wrist turns the hook outward.
- **L3 Turned Aside.** Iron across to the left shoulder. The rear foot circles behind. A backhand that pushes more than it cuts. A flat gold arc. Sparks curl round the hook. The opponent is steered past. The fighter now stands at their flank.
- **L4 Catch.** Low, hook up. The knees straighten. The iron rises beneath the wrist. A brief curl. A hooked flash. The arm is lifted. The caught hand is held for a blink before release.
- **H1 Arrest.** One foot raised, iron far back. The foot stamps beside the opponent's. The iron comes down from shoulder to hip. A measured wait and a crisp end. A gold slash. A star and a jolt. The opponent is sent to a knee. The fighter stands over them, iron level.
- **H2 Twist and Take.** Iron across the body, back turning. A full turn away from the opponent. The hook catches and drags right round. Tight and quick. A coil of gold. Sparks torn with it. The opponent is turned about. The fighter faces them again from the other side.
- **C Judgement.** Standing on one leg, open palm forward, iron cocked behind the head. The raised foot comes down and the ground answers. One straight blow through the guard. Ceremony, then a full stop. Gold crescent. Eight sparks like a seal, a held beat. The opponent drops where they stand. The palm lowers, then the iron.

## Nodachi · 野太刀
Stance: long blade over the right shoulder, body turned. Guard: blade across, back hand high. Recovery: the tip sinks to the ground, then is lifted by a step.
- **L1 Field Cut.** Sword behind the right shoulder. A long passing step with the left. The blade falls through the whole diagonal, the feet arriving before it. A long red ribbon. A wide streak. The opponent is pushed down and aside. The follow-through turns the fighter's back slightly.
- **L2 Furrow.** The point drags by the left heel, sparking. The right leg drives through. It rises to the right shoulder. Drag, then release. Friction sparks and a tall ribbon. A climbing spray. The opponent is lifted. The sword is high for the next.
- **L3 Horizon.** Wound right, feet wide and still. The weight crosses from foot to foot. A level cut at full length. Slow edge, fast tip. A long flat ribbon. A broad streak. The opponent is swept. The blade circles up behind.
- **L4 Banner Falls.** Sword straight up, front foot light. A deep drop into a long stance. A vertical cut. A tall red line. A bright seam. The opponent is bowed. The point waits near the stone.
- **H1 Cavalry Breaker.** Blade hanging down the back, body turned away. Two steps in one. The great diagonal, shoulder to ankle. A hard wind and a long finish. A deep red crescent and grit. A crushing pause. The opponent is felled sideways. The fighter lets the blade pull the hips round.
- **H2 Returning Storm.** Blade far to the left. A full turn to the right. The sword comes round behind the shoulders and through. Gathers for the whole circle. A red ring. Dust at the feet. The opponent is hurled aside. The blade is caught on the shoulder.
- **C Red Horizon.** Back fully turned, blade level behind, knees deep. The body unwinds with a leaping step. The long edge crosses the whole field of view. Held breath, then a storm. A wide red crescent rushes on, dust rising beneath. A long freeze. The opponent is thrown and turned. The fighter ends with the back leg trailing and the sword at arm's length.

## Tachi · 太刀
Stance: blade trailing low at the right, one hip forward. Guard: hilt high, blade hanging like a curtain. Recovery: the blade sinks in a curve back to the hip.
- **L1 New Moon.** Low at the right, weight behind. The hips roll forward and up. The curve rises from knee to left shoulder. One soft swell. A violet crescent. A rising streak. The opponent opens up. The blade turns over at the top.
- **L2 Setting Moon.** Tall, blade over the left shoulder. The right foot steps across. The same curve comes down to the right. No break between them. The trails form an S. A falling streak. The opponent sinks aside. The edge is low and turned.
- **L3 Moon on Water.** Low coil. The feet slide round each other. The cut sweeps level and lifts at the end. A wave of violet. Sparks drift sideways. The opponent is carried round. The blade is overhead, light.
- **L4 Clouds Part.** On the toes. The front foot settles. A straight cut softened by the curve. A slender ribbon. A clean seam. The opponent bows. The blade falls through to the hip.
- **H1 Half Moon.** Folded over the hilt, back low. The body unfolds into a leap. The blade draws half a circle from heel to sky. Deep, then weightless. A tall violet crescent. A climbing burst. The opponent leaves the ground. The fighter hangs a moment, arm high.
- **H2 Moonset.** Arm high, turned left. A descending full turn. The blade spirals from above to knee height. A falling spiral of light. Sparks along the curve. The opponent is wound down. The fighter ends in a low, wide curtsey.
- **C Full Moon.** Tip resting on stone far behind, body long and low. The drag throws sparks, then the leap comes. The edge draws an entire circle upward. Slow scrape, long flight. A great standing crescent of violet. The light holds with the freeze. The opponent is carried upward. The fighter lands softly, blade drifting down.

## Tessen · 鉄扇
Stance: tall, narrow, fan open before the chest. Guard: fan covering the face, body turned away. Recovery: the fan sweeps past the face and settles.
- **L1 Brushing Dust.** Fan at the left shoulder. A small cross-step. A flick from left to right, all wrist. A pale green fan of light. A light clip. The face turns away. The wrist has already turned.
- **L2 Brushing Again.** Fan at the right ear. The hips sway the other way. A flick back to the left. A second leaf of light. A light clip. The face turns back. The fan lifts closed.
- **L3 Tap of the Lord.** On the toes, fan above the head. The heels drop. Iron ribs come straight down. A short thick trail. A heavy little clack. The head bows. The fan opens at the waist.
- **L4 Lifting the Veil.** Bent at the knee, fan low. A rise onto one leg. The fan scoops upward past the chin. A curling breeze. Green motes climb. The chin lifts. The raised foot begins the turn.
- **H1 Autumn Gust.** Fan far left, arms wrapped. A full dancer's turn to the right. The open fan pushes a wall of air. Soft start, hard edge. A ring and streaming wind. The gust strikes as well as the iron. The opponent is blown round. The arm floats down after.
- **H2 Bowing Willow.** Tall on one leg, fan behind the head. The body bows deeply. The fan slaps the air to the ground. A pale wave runs out along the stone. A clap. The opponent is pressed down. A slow unfurling to full height.
- **C Kamikaze.** On one leg, fan hiding the face, free arm trailing; the wind gathers. A leaping turn, robes wide. The fan opens the storm. A whisper, then a roar. A great green crescent carrying dust. A ring and a long beat. The opponent is lifted and blown away. The fighter lands in a bow, fan before the lips.

## Legendary Odachi · 大太刀
Stance: turned side-on, the blade trailing behind. Guard: braced under the blade, shoulder behind it. Recovery: the point is planted and leaned on before the weight is drawn back.
- **L1 Tide.** Blade behind, hips far ahead of the hands. The rear leg swings round. A cut across half the ring; the body moves first and the steel follows. A sheet of gold. A broad streak, grit. The opponent is swept bodily. The blade's weight drags the fighter a step.
- **L2 Avalanche.** Blade high over the left shoulder. The right foot falls forward. A diagonal down to the right that cannot be called back. A broad falling sheet. A heavy flash. The opponent is driven down. The point touches stone.
- **L3 Judgement Bell.** Raised to its full height, heels up. The hips sit straight down. A vertical fall. Long up, short down. A gold pillar. Dust from the feet. The opponent kneels. The blade rests level.
- **L4 Ebb.** Wound left, back half turned. The left leg pushes across. The same great arc in reverse. A second sheet. Sparks and grit. The opponent is carried back. The blade settles behind the shoulder.
- **H1 Mountain Falls.** The front knee rises with the blade behind the back. A stamp, then the knee goes down. The edge splits the space from sky to stone. Agony in the lift, nothing in the fall. Gold light, cracks, a dust ring. The longest ordinary freeze. The opponent is crushed. The blade is worked free with both hands.
- **H2 World Turns.** The point carves a scraping circle behind. A full, stamping turn. The blade completes the ring at chest height. Friction sparks, then a golden ring and wind. The opponent is cast aside. Two steps to stop the steel.
- **C Heavenfall.** Standing tall and still, the enormous blade raised by degrees to the sky while light gathers on the edge. One stride. It descends, and the fighter goes down with it. A standing crescent of pressure runs along the ground. Cracks open, dust rings out, the screen jolts. The deepest freeze in the game. The opponent is hurled from their feet. The fighter remains kneeling behind the blade, then leans on it to rise.
