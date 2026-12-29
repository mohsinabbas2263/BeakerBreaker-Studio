<?php

/**
 * FR-02.4: ten more questions for each safety tier, so that an attempt (ten questions)
 * is a real draw from a bank of twenty. The first ten of each tier are in
 * SafetyTierQuestionSeeder.
 *
 * SR-09: every item stays inside laboratory conduct.
 *
 * Read by the seeder (new database) and by the migration
 * 2026_12_29_000100_grow_safety_question_banks (a database already in use).
 * Each row: tier, prompt, options, position of the right option, explanation.
 */
$bank = [
    // ── Tier 1: Basic Lab Rules ──────────────────────────────────────────────
    [1, 'Which shoes are suitable for practical work?', ['Closed shoes that cover the whole foot', 'Open sandals, because they are cool', 'Slippers, because they come off quickly', 'Any shoes, if you stand still'], 0, 'Closed shoes protect the feet from spills, hot drops and broken glass.'],
    [1, 'You think of an interesting mixture that is not in the instructions. What do you do?', ['Try it with a very small amount', 'Ask the teacher and do not try it on your own', 'Try it after the others have left', 'Ask a classmate to try it'], 1, 'Only experiments the teacher has approved are carried out. An unplanned mixture can react in a way nobody is ready for.'],
    [1, 'Water has been spilt on the laboratory floor. What is the right action?', ['Leave it, because water is harmless', 'Walk around it and carry on', 'Tell others and wipe it up at once', 'Cover it with a school bag'], 2, 'A wet floor makes people slip, and a fall while carrying glass or chemicals is serious.'],
    [1, 'Why is a laboratory coat worn buttoned up?', ['It looks neat in photographs', 'It keeps you warm near the window', 'It shows which class you are in', 'It shields skin and clothes, and no loose cloth hangs near a flame'], 3, 'An open coat leaves clothes uncovered and its loose edges can catch on apparatus or a flame.'],
    [1, 'What should you do with the written instructions before you start?', ['Read them all the way through', 'Read only the first step', 'Read them if something goes wrong', 'Copy what the next group does'], 0, 'Reading everything first shows you the hazards and what comes next, so no step takes you by surprise.'],
    [1, 'You notice that the rim of a beaker is chipped. What do you do?', ['Use it with the chip facing away', 'Do not use it and give it to the teacher', 'Put it back on the shelf quietly', 'Rub the chip smooth with paper'], 1, 'Chipped glass cuts skin and can crack when it is heated. The teacher takes it out of use.'],
    [1, 'When may you take off your safety goggles?', ['As soon as your own experiment is finished', 'When they feel uncomfortable', 'When the teacher says that all practical work is over', 'While you write down your readings'], 2, 'Another group may still be heating or pouring, so your eyes are at risk until everyone has finished.'],
    [1, 'What should be checked at the gas taps and switches before you leave the laboratory?', ['That they are clean', 'That they are easy to reach', 'That they are ready for the next class to use', 'That they are all turned off'], 3, 'A gas tap or heater left on is a fire risk in an empty room.'],
    [1, 'A scarf, dupatta or loose sleeve should be:', ['Tucked in or tied back so that it cannot hang over the bench', 'Left loose for comfort', 'Used to hold hot apparatus', 'Made wet before the practical'], 0, 'Loose cloth can catch fire or pull apparatus over.'],
    [1, 'Used filter paper and other solid waste goes:', ['Into the sink with plenty of water', 'Into the container the teacher has named for it', 'Under the bench until the end of term', 'Into your school bag'], 1, 'Solids block the sink, and some of them need separate disposal.'],

    // ── Tier 2: Chemical Handling ────────────────────────────────────────────
    [2, 'What must you check on a reagent bottle before using it?', ['How full the bottle is', 'The colour of the cap', 'The name and the concentration on the label', 'The date the school was opened'], 2, 'Two bottles can look alike and hold different substances or strengths. Read the label each time.'],
    [2, 'A label shows a skull and crossbones. What does it warn about?', ['The substance catches fire easily', 'The substance is very cold', 'The substance harms fish only', 'The substance is toxic'], 3, 'The skull and crossbones marks a substance that can poison people, even in a small amount.'],
    [2, 'What do you do with the stopper while you pour from a reagent bottle?', ['Keep it clean and put it back as soon as you have poured', 'Lay it face down on the bench', 'Put it on any other bottle', 'Leave the bottle open until the end of the lesson'], 0, 'A dirty or swapped stopper carries one chemical into another bottle.'],
    [2, 'How is a powdered chemical taken from its jar?', ['With your fingers', 'With a clean, dry spatula', 'By tipping the jar over the bench', 'With the spatula used for the last chemical'], 1, 'A clean, dry spatula keeps the chemical off your skin and keeps the jar pure.'],
    [2, 'An experiment will give off irritating fumes. Where should it be done?', ['In a corner with the door shut', 'Beside a classmate who can watch', 'In a fume cupboard that is switched on', 'On your lap, away from the bench'], 2, 'A working fume cupboard draws the fumes away before anyone breathes them.'],
    [2, 'You have some chemical left over at the end of the experiment. What do you do with it?', ['Take it home', 'Pour it into any empty bottle', 'Mix it with the other leftovers', 'Put it in the waste container the teacher has shown you'], 3, 'Leftovers can react with each other or harm the drains, so each one goes where the teacher says.'],
    [2, 'Why should you label every beaker and test tube that you fill?', ['So that nobody mistakes one clear liquid for another', 'So that the teacher can see your handwriting', 'So that the glass looks tidy', 'So that the liquid stays cool'], 0, 'Water, acid and alkali can look exactly the same.'],
    [2, 'How much of a chemical should you take?', ['As much as the test tube holds', 'Only the amount given in the instructions', 'Twice the amount, in case of a mistake', 'Whatever is left in the bottle'], 1, 'Larger amounts give stronger reactions, more heat and more waste.'],
    [2, 'You are pouring a corrosive liquid. Where should the container that receives it be?', ['Held up in front of your eyes', 'Balanced on an open book', 'On the bench, below eye level', 'In the hand of a classmate'], 2, 'On a steady bench below eye level, a splash is less likely to happen and less likely to reach your face.'],
    [2, 'A few drops of dilute acid fall on the bench. What is the right action?', ['Wipe them with your sleeve', 'Leave them to dry', 'Blow them off the edge', 'Tell the teacher and clean them up in the way you are told'], 3, 'As the water dries off, the acid left behind gets stronger and can burn the next person who touches it.'],

    // ── Tier 3: Fire and Heat Safety ─────────────────────────────────────────
    [3, 'What should be checked on a Bunsen burner before it is lit?', ['That the rubber tube has no cracks and fits firmly', 'That the burner is brightly coloured', 'That the burner is still warm', 'That the gas tap has been on for a minute'], 0, 'A cracked or loose tube leaks gas, which can catch fire.'],
    [3, 'What is the safe order for lighting a Bunsen burner?', ['Turn on the gas, then look for a match', 'Close the air hole, bring the lit splint to the top, then turn on the gas', 'Open the air hole, turn on the gas and wait', 'Turn on the gas and blow gently'], 1, 'If the flame is ready before the gas flows, no gas can build up. A closed air hole gives a flame that is easy to see.'],
    [3, 'You smell gas in the laboratory. What should you do?', ['Light a splint to find the leak', 'Switch on the lights to look for it', 'Tell the teacher at once and light nothing', 'Carry on, because the smell will go away'], 2, 'A flame or the spark from a switch can set off leaking gas.'],
    [3, 'How do you hold a test tube while heating it?', ['In your fingers, near the top', 'With a folded sheet of paper', 'Upright in your closed hand', 'At a slant, in a test tube holder'], 3, 'The holder keeps your hand away from the heat, and the slant lets the liquid heat gently.'],
    [3, 'How full should a test tube be when a liquid is heated in it?', ['About one third or less', 'Exactly half', 'Three quarters', 'Up to the rim'], 0, 'Boiling liquid needs room to rise. A tube that is too full spurts out hot liquid.'],
    [3, 'When may a lit burner be left with nobody watching it?', ['For less than five minutes', 'Never', 'When the flame is yellow', 'When the door is open'], 1, 'A flame can reach something or go out and leak gas at any moment, so somebody always stays with it.'],
    [3, 'A flammable liquid has to be warmed. Which method is safe?', ['A low blue flame under the beaker', 'A candle under the beaker', 'A bath of hot water with no flame nearby', 'A burner held above the beaker'], 2, 'The vapour of a flammable liquid can travel to a flame and catch fire. Hot water warms it with no flame.'],
    [3, 'What does hot glass look like?', ['It always glows red', 'It turns blue', 'It becomes cloudy', 'Exactly the same as cold glass'], 3, 'You cannot see that glass is hot, so treat it as hot until it has had time to cool.'],
    [3, 'Why is water never poured on burning oil?', ['The water turns to steam at once and throws burning oil around', 'The water makes the oil too cold', 'The oil dissolves in the water', 'The water costs too much'], 0, 'Water sinks under the oil, boils at once and spreads the fire.'],
    [3, 'How does a fire blanket put out a small fire?', ['It makes the fire colder than ice', 'It keeps air away from the fire', 'It soaks up the fuel', 'It blows the flame out'], 1, 'A fire needs oxygen. When the blanket covers it completely, the oxygen is used up and the fire goes out.'],

    // ── Tier 4: First Aid and Emergency ──────────────────────────────────────
    [4, 'You want to help an injured classmate. What do you check first?', ['Whose fault the accident was', 'Whether the experiment can be saved', 'That it is safe for you to go near', 'What time the lesson ends'], 2, 'Fire, gas, chemicals or electricity can hurt the helper too, and then there are two people to rescue.'],
    [4, 'Acid has soaked into a classmate\'s sleeve. What should be done?', ['Let the sleeve dry in the sun', 'Rub the sleeve with a towel', 'Cover the sleeve with a second coat', 'Take off the wet clothing while rinsing the skin with plenty of water'], 3, 'Wet clothing holds the acid against the skin, so it has to come off while the water runs.'],
    [4, 'A classmate feels faint and falls down. What helps while the teacher is coming?', ['Lay them flat and raise their legs', 'Stand them up straight away', 'Make them drink quickly', 'Shake them hard'], 0, 'Lying flat with the legs raised helps blood to reach the brain.'],
    [4, 'A burn has formed a blister. What do you do with the blister?', ['Burst it with a clean pin', 'Leave it unbroken', 'Rub it until it is flat', 'Peel off the skin'], 1, 'The unbroken skin keeps germs out of the burn.'],
    [4, 'A classmate is still touching a faulty electrical device. What is the first action?', ['Pull them away by the hand', 'Pour water on the device', 'Switch off the power without touching them', 'Take the device out of their hand'], 2, 'Electricity can pass through the person into you. Cut the power first.'],
    [4, 'A cut is bleeding heavily. What is done while help is on the way?', ['Hold the wound under hot water', 'Leave it open to the air', 'Tie a thread around the finger', 'Press firmly on it with a clean pad'], 3, 'Steady pressure slows the bleeding and helps the blood to clot.'],
    [4, 'A piece of glass is stuck deep in a wound. What should you do?', ['Leave it in place and get trained help', 'Pull it out quickly', 'Push it in further', 'Wash it out with a strong jet of water'], 0, 'The glass may be holding back the bleeding. Pulling it out can make the wound worse.'],
    [4, 'A doctor will see a student who was splashed with a chemical. What is most useful to tell the doctor?', ['The marks for the practical', 'The name of the chemical on the label', 'The colour of the beaker', 'The names of everyone in the class'], 1, 'The treatment depends on the chemical, so its name, taken from the label, saves time.'],
    [4, 'Which number calls the Rescue service in Pakistan?', ['4040', '1234', '1122', '1000'], 2, 'Rescue 1122 sends an ambulance or a fire team. In school, tell a teacher first so that an adult makes the call.'],
    [4, 'You have left the building during a fire alarm. What do you do next?', ['Go back for your notebook', 'Go home without telling anyone', 'Wait beside the laboratory door', 'Stay at the assembly point until you have been counted'], 3, 'If you are missing from the count, someone may go into the fire to look for you.'],
];

return array_map(fn (array $q) => [
    'tier_number' => $q[0], 'prompt' => $q[1], 'options' => $q[2], 'correct_option' => $q[3], 'explanation' => $q[4],
], $bank);
