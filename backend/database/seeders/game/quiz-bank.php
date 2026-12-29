<?php

/**
 * Six more knowledge-quiz questions for each game experiment. Together with the four
 * written beside its steps, every experiment has a bank of ten; QuizController hands
 * out six at a time and changes them on a retry (FR-04.5).
 *
 * Keyed by experiment slug. The correct option is always written first: the server
 * shuffles the options before a student sees them (FR-02.5). Never reword a prompt
 * that is already live without a migration, because the prompt is what the seeder
 * matches on.
 */
$q = fn (string $prompt, array $options, string $explanation): array => [
    'prompt' => $prompt, 'options' => $options, 'correct_option' => 0, 'explanation' => $explanation,
];

return [

    // ── Class 9 ──────────────────────────────────────────────────────────────

    'p9-hydrated-copper-sulphate' => [
        $q('How many water molecules are in each formula unit of blue copper sulphate crystals?', ['Five', 'Two', 'Seven', 'Ten'], 'The formula is CuSO₄·5H₂O, so each unit holds five water molecules.'),
        $q('Copper sulphate that has lost its water is called:', ['Anhydrous', 'Hydrated', 'Saturated', 'Diluted'], 'Anhydrous means "without water".'),
        $q('Why is the test tube tilted slightly downwards at the mouth while heating the crystals?', ['So condensed water cannot run back onto the hot glass', 'So the crystals fall out as they turn white', 'So that air cannot get into the tube', 'So the flame heats the mouth of the tube'], 'Cold water running back onto hot glass could crack the tube.'),
        $q('What does the sign ⇌ in the equation tell you?', ['The change can go both ways', 'The change is very fast', 'Heat is never needed', 'Two gases are formed'], 'The double arrow marks a reversible change.'),
        $q('The water held inside the crystals is called water of:', ['Crystallisation', 'Condensation', 'Evaporation', 'Neutralisation'], 'Water of crystallisation is part of the crystal structure.'),
        $q('Adding water to the white powder makes the tube feel warm. This change is:', ['Exothermic', 'Endothermic', 'A filtration', 'A distillation'], 'A change that gives out heat is exothermic.'),
    ],

    'p9-litmus-household' => [
        $q('A base turns red litmus:', ['Blue', 'Green', 'Colourless', 'Yellow'], 'Bases turn red litmus blue.'),
        $q('Litmus is obtained from:', ['Lichens', 'Limestone', 'Petroleum', 'Seaweed ash'], 'Litmus is a natural dye made from lichens.'),
        $q('A solution changes neither red nor blue litmus. The solution is:', ['Neutral', 'Acidic', 'Basic', 'Saturated'], 'Only acids and bases change litmus; a neutral solution does not.'),
        $q('Lemon juice will turn:', ['Blue litmus red', 'Red litmus blue', 'Both strips blue', 'Neither strip'], 'Lemon juice contains citric acid, and acids turn blue litmus red.'),
        $q('A substance that shows by its colour whether a solution is acidic or basic is called:', ['An indicator', 'A catalyst', 'A solvent', 'A precipitate'], 'Litmus is one example of an acid–base indicator.'),
        $q('Red litmus stays red in a solution. What can you say for certain?', ['The solution is not basic', 'The solution is acidic', 'The solution is pure water', 'The solution is basic'], 'It could be acidic or neutral. Test with blue litmus to decide.'),
    ],

    'p9-zinc-acid-hydrogen' => [
        $q('How can you see that a gas is being made in the test tube?', ['Bubbles rise from the zinc', 'The acid turns blue', 'The zinc grows larger', 'A solid settles at the bottom'], 'Bubbles forming on the metal are hydrogen gas leaving.'),
        $q('Which of these metals gives hydrogen with dilute sulphuric acid?', ['Magnesium', 'Copper', 'Silver', 'Gold'], 'Magnesium is above hydrogen in the reactivity series; the other three are below it.'),
        $q('When hydrogen burns in air it forms:', ['Water', 'Carbon dioxide', 'Hydrogen peroxide', 'Zinc oxide'], '2H₂ + O₂ → 2H₂O.'),
        $q('Why does gentle warming make the bubbles come faster?', ['Particles move faster and collide more often', 'Zinc becomes a different metal', 'The acid turns into water', 'Heat adds more zinc to the tube'], 'A higher temperature means more frequent and more energetic collisions.'),
        $q('In this reaction zinc takes the place of hydrogen in the acid. This is called:', ['Displacement', 'Neutralisation', 'Decomposition', 'Condensation'], 'A more reactive element displaces a less reactive one from its compound.'),
        $q('Compared with air, hydrogen gas is:', ['Much lighter', 'Slightly heavier', 'Much heavier', 'Exactly equal in density'], 'Hydrogen is the lightest gas, so it rises.'),
    ],

    'p9-unblock-drain' => [
        $q('The reaction between vinegar and sodium bicarbonate is a type of:', ['Neutralisation', 'Combustion', 'Distillation', 'Electrolysis'], 'An acid reacts with a base to give a salt and water.'),
        $q('How does the fizzing help to clear the drain?', ['The gas pushes and loosens the blockage', 'The gas melts the metal pipe', 'The gas freezes the grease', 'The gas turns the blockage to salt'], 'Carbon dioxide bubbles disturb and loosen the blockage.'),
        $q('Which salt forms in this reaction?', ['Sodium acetate', 'Sodium chloride', 'Calcium carbonate', 'Sodium sulphate'], 'Acetic acid and sodium bicarbonate give sodium acetate, CH₃COONa.'),
        $q('Why is boiling water poured in at the end?', ['To wash the loosened blockage away', 'To start the acid reaction', 'To make more carbon dioxide', 'To turn the salt back into acid'], 'Hot water softens grease and carries the loosened material away.'),
        $q('Which acid is present in vinegar?', ['Acetic acid', 'Citric acid', 'Hydrochloric acid', 'Sulphuric acid'], 'Vinegar is a dilute solution of acetic (ethanoic) acid.'),
        $q('Which everyday name is used for sodium bicarbonate?', ['Baking soda', 'Table salt', 'Washing soda', 'Bleach'], 'NaHCO₃ is baking soda. Washing soda is sodium carbonate.'),
    ],

    'f9-identify-gases' => [
        $q('Carbon dioxide turns lime water:', ['Milky', 'Blue', 'Purple', 'Orange'], 'Insoluble white calcium carbonate forms and clouds the solution.'),
        $q('Which gas burns with a pop?', ['Hydrogen', 'Oxygen', 'Carbon dioxide', 'Ammonia'], 'A burning splint gives a squeaky pop with hydrogen.'),
        $q('Why must the litmus paper be damp when testing for ammonia?', ['The gas must dissolve in water to act on the litmus', 'Dry paper would catch fire', 'Water changes the paper from red to blue', 'Damp paper is easier to hold'], 'Ammonia dissolves in the water and forms an alkaline solution.'),
        $q('The white solid that makes lime water cloudy is:', ['Calcium carbonate', 'Calcium hydroxide', 'Calcium chloride', 'Calcium sulphate'], 'CO₂ + Ca(OH)₂ → CaCO₃ + H₂O.'),
        $q('How should you smell an unknown gas in the laboratory?', ['Gently wave a little towards your nose', 'Put your nose over the tube', 'Breathe in deeply once', 'Heat it first, then sniff it'], 'Wafting keeps the amount of gas you breathe in very small.'),
        $q('Which of these gases has a yellow-green colour?', ['Chlorine', 'Oxygen', 'Hydrogen', 'Carbon dioxide'], 'Chlorine is yellow-green; the other three are colourless.'),
    ],

    'f9-test-for-water' => [
        $q('What is the formula of the blue substance that forms?', ['CuSO₄·5H₂O', 'CuSO₄', 'Cu(OH)₂', 'CuO'], 'Water joins the white solid to give blue hydrated copper(II) sulphate.'),
        $q('How can white anhydrous copper(II) sulphate be made from the blue crystals?', ['By heating them', 'By cooling them', 'By adding water', 'By adding an acid'], 'Heat drives off the water of crystallisation.'),
        $q('Which liquid would NOT turn anhydrous copper(II) sulphate blue?', ['Dry petrol', 'Sea water', 'Lemon juice', 'Milk'], 'The other three all contain water.'),
        $q('Which property would tell you that a water sample is pure?', ['It boils at exactly 100 °C at sea level', 'It turns the white powder blue', 'It is colourless', 'It has no smell'], 'The colour test only shows water is present. A sharp boiling point shows purity.'),
        $q('Why should anhydrous copper(II) sulphate be kept in a closed container?', ['It takes in moisture from the air', 'It turns into a gas in air', 'It burns when it meets oxygen', 'It is changed by sunlight into copper'], 'Water vapour in the air slowly turns it blue.'),
        $q('Another substance that shows water by changing from blue to pink is:', ['Cobalt chloride', 'Sodium chloride', 'Calcium carbonate', 'Potassium iodide'], 'Anhydrous cobalt chloride is blue and turns pink with water.'),
    ],

    'f9-oxidising-reducing-agents' => [
        $q('A reducing agent:', ['Loses electrons and is oxidised', 'Gains electrons and is reduced', 'Never changes in a reaction', 'Always contains oxygen'], 'It gives electrons to the other substance, so it is itself oxidised.'),
        $q('A reaction in which oxidation and reduction happen together is called a:', ['Redox reaction', 'Neutralisation reaction', 'Precipitation reaction', 'Hydration reaction'], 'Red-ox: reduction and oxidation always go together.'),
        $q('Hydrogen peroxide turns iodide ions into:', ['Iodine', 'Iodic acid', 'Hydrogen iodide', 'Oxygen'], 'H₂O₂ + 2I⁻ + 2H⁺ → I₂ + 2H₂O.'),
        $q('In the first test, iron(II) sulphate is the:', ['Reducing agent', 'Oxidising agent', 'Indicator', 'Catalyst'], 'Fe²⁺ gives electrons to the permanganate ion.'),
        $q('When Fe²⁺ changes to Fe³⁺ it:', ['Loses one electron', 'Gains one electron', 'Loses two electrons', 'Gains a proton'], 'Losing one negative charge makes the ion one step more positive.'),
        $q('The reddish-brown colour in the second test is due to:', ['Iodine', 'Iron(III) ions', 'Manganate(VII) ions', 'Bromine'], 'Iodine in solution with iodide is reddish-brown.'),
    ],

    'f9-saturated-sugar-solution' => [
        $q('A solution that can still dissolve more sugar at that temperature is:', ['Unsaturated', 'Saturated', 'Supersaturated', 'Neutral'], 'There is still room for more solute, so it is unsaturated.'),
        $q('In a sugar solution, water is the:', ['Solvent', 'Solute', 'Residue', 'Precipitate'], 'The solvent does the dissolving; sugar is the solute.'),
        $q('A solution that holds more solute than a saturated one at the same temperature is:', ['Supersaturated', 'Unsaturated', 'Dilute', 'Anhydrous'], 'It is unstable, and a small crystal can make the extra solute come out.'),
        $q('What usually happens when a hot saturated sugar solution cools?', ['Sugar crystals can form', 'More sugar dissolves', 'The sugar turns to gas', 'The water becomes acidic'], 'Less sugar stays dissolved at a lower temperature.'),
        $q('Which action makes sugar dissolve faster without letting more dissolve in the end?', ['Stirring', 'Heating strongly', 'Adding more water', 'Adding more sugar'], 'Stirring changes the speed only. Heat and extra water change how much can dissolve.'),
        $q('Why must the temperature be stated when we call a solution saturated?', ['Solubility changes with temperature', 'Sugar melts at room temperature', 'Water has no mass when hot', 'Colour changes with temperature'], 'A solution saturated at 25 °C can dissolve more at 60 °C.'),
    ],

    'f9-water-melting-point' => [
        $q('While pure ice is melting, its temperature:', ['Stays at 0 °C', 'Rises steadily', 'Falls slowly', 'Jumps to 100 °C'], 'The heat goes into melting the ice, not into raising the temperature.'),
        $q('An ice sample starts to melt at −3 °C. The water it was made from is:', ['Impure', 'Pure', 'Boiling', 'Distilled'], 'Pure ice melts at 0 °C. A lower value shows dissolved impurities.'),
        $q('Melting is a change from:', ['Solid to liquid', 'Liquid to solid', 'Liquid to gas', 'Solid to gas'], 'Liquid to solid is freezing.'),
        $q('Compared with a pure solid, an impure solid usually melts:', ['Over a range of temperatures', 'At one sharp temperature', 'Only when it is stirred', 'Without needing any heat'], 'A sharp melting point is a sign of purity.'),
        $q('Which instrument measures the melting point in this activity?', ['Thermometer', 'Burette', 'Balance', 'Barometer'], 'The thermometer reads the temperature at which melting begins.'),
        $q('Why is salt spread on icy roads in cold countries?', ['It lowers the melting point, so the ice melts', 'It raises the melting point, so the ice stays', 'It reacts with ice and burns', 'It turns the ice straight into gas'], 'Dissolved salt lowers the temperature at which ice melts.'),
    ],

    'f9-water-boiling-point' => [
        $q('While pure water is boiling, its temperature:', ['Stays constant', 'Keeps rising', 'Falls to 0 °C', 'Rises, then falls'], 'The heat goes into changing the liquid to vapour.'),
        $q('On a high mountain water boils:', ['Below 100 °C', 'At exactly 100 °C', 'Above 100 °C', 'At 0 °C'], 'Air pressure is lower, so the water boils at a lower temperature.'),
        $q('A water sample boils at 102 °C at sea level. It most likely:', ['Contains dissolved impurities', 'Is perfectly pure', 'Contains no minerals', 'Is anhydrous'], 'Dissolved solids raise the boiling point.'),
        $q('Boiling is a change from:', ['Liquid to gas', 'Gas to liquid', 'Solid to liquid', 'Liquid to solid'], 'Gas to liquid is condensation.'),
        $q('Which water would be closest to pure?', ['Distilled water', 'River water', 'Sea water', 'Well water'], 'Distillation leaves dissolved solids behind.'),
        $q('What are the bubbles in water that is boiling strongly?', ['Water vapour', 'Hydrogen', 'Oxygen from water breaking up', 'Carbon dioxide only'], 'Boiling is a physical change: liquid water becomes water vapour.'),
    ],

    // ── Class 10 ─────────────────────────────────────────────────────────────

    'p10-diffusion-hcl-nh3' => [
        $q('Where does the white ring form?', ['Nearer the HCl end', 'Nearer the NH₃ end', 'Exactly in the middle', 'Outside the tube'], 'Ammonia travels further in the same time, so the gases meet nearer the HCl end.'),
        $q('Diffusion is the movement of particles from:', ['Higher to lower concentration', 'Lower to higher concentration', 'Cold places to hot places only', 'Solids into metals only'], 'Particles spread out by random motion until they are evenly mixed.'),
        $q('The relation between rate of diffusion and molar mass is given by the law of:', ['Graham', 'Boyle', 'Charles', 'Avogadro'], "Graham's law: rate is inversely proportional to the square root of the molar mass."),
        $q('What is the molar mass of ammonia, NH₃?', ['17 g/mol', '14 g/mol', '36.5 g/mol', '53.5 g/mol'], '14 + 3 × 1 = 17 g/mol.'),
        $q('Which of these gases would diffuse fastest at the same temperature?', ['H₂', 'O₂', 'CO₂', 'HCl'], 'Hydrogen has the smallest molar mass, 2 g/mol.'),
        $q('Why does the ring take some time to appear?', ['Gas particles keep colliding with air particles', 'The gases must first turn into liquids', 'The glass has to warm up', 'Cotton wool reacts slowly with glass'], 'Collisions with air change their direction, so the journey along the tube is slow.'),
    ],

    'p10-rate-concentration' => [
        $q('Which piece of apparatus measures the volume of gas made?', ['Gas syringe', 'Burette', 'Thermometer', 'Balance'], 'The plunger moves out as gas collects and the scale gives the volume.'),
        $q('Which of these should be kept the same in both runs?', ['Mass and size of the limestone pieces', 'Concentration of the acid', 'Volume of gas collected each second', 'Time taken to finish'], 'Only one variable is changed in a fair test.'),
        $q('On a graph of gas volume against time, a faster reaction has a:', ['Steeper curve at the start', 'Flatter curve at the start', 'Straight horizontal line', 'Curve that goes below zero'], 'A steep slope means more gas is made each second.'),
        $q('Why does the reaction slow down as time passes?', ['The acid is being used up', 'The limestone gains mass', 'The flask becomes larger', 'The gas turns back to acid'], 'Fewer acid particles are left, so collisions become less frequent.'),
        $q('What would powdered limestone do to the rate?', ['Increase it', 'Decrease it', 'Leave it unchanged', 'Stop the reaction'], 'Powder has a larger surface area, so more collisions happen.'),
        $q('In 20 s, 40 cm³ of gas is collected. The average rate is:', ['2 cm³/s', '0.5 cm³/s', '20 cm³/s', '800 cm³/s'], 'Rate = volume ÷ time = 40 ÷ 20 = 2 cm³/s.'),
    ],

    'p10-sodium-sulphate-crystals' => [
        $q('Phenolphthalein in sodium hydroxide solution is:', ['Pink', 'Colourless', 'Yellow', 'Blue'], 'It is pink in alkali and colourless in acid.'),
        $q('Which piece of apparatus adds the acid in a controlled way?', ['Burette', 'Beaker', 'Funnel', 'Evaporating dish'], 'A burette lets the acid run in drop by drop and shows the volume.'),
        $q('The end point is reached when the pink colour:', ['Just disappears', 'Becomes darker', 'Turns blue', 'Changes to yellow'], 'Acid has just neutralised all the alkali.'),
        $q('What is the formula of sodium sulphate?', ['Na₂SO₄', 'NaSO₄', 'Na₂SO₃', 'NaHSO₄'], 'Two Na⁺ ions balance one SO₄²⁻ ion.'),
        $q('Why is the solution cooled after it has been concentrated?', ['The salt is less soluble when cold, so crystals form', 'The salt boils away when it is cold', 'The acid becomes stronger when cold', 'The indicator only works when cold'], 'As the solution cools, less salt stays dissolved.'),
        $q('A reaction between an acid and an alkali is called:', ['Neutralisation', 'Oxidation', 'Decomposition', 'Displacement'], 'The acid and alkali form a salt and water.'),
    ],

    'p10-zinc-sulphate-crystals' => [
        $q('How do you know that all the acid has been used up?', ['Fizzing stops and some zinc is left over', 'The solution turns blue', 'All of the zinc has disappeared', 'The beaker becomes very cold'], 'Leftover zinc with no more bubbles means no acid remains.'),
        $q('In this filtration, the filtrate contains:', ['Zinc sulphate solution', 'Unreacted zinc', 'Hydrogen gas', 'Zinc oxide powder'], 'The dissolved salt passes through the paper; extra zinc stays behind.'),
        $q('The solid left on the filter paper is called the:', ['Residue', 'Filtrate', 'Solvent', 'Distillate'], 'Residue stays on the paper; filtrate goes through.'),
        $q('Could zinc sulphate be made in this way using copper metal instead of zinc?', ['No, copper contains no zinc and does not react', 'Yes, copper turns into zinc in acid', 'Yes, but only if it is heated strongly', 'No, because copper dissolves too quickly'], 'The metal gives the salt its metal ion, and copper does not react with dilute acid.'),
        $q('What is the formula of zinc sulphate?', ['ZnSO₄', 'Zn₂SO₄', 'ZnS', 'Zn(SO₄)₂'], 'One Zn²⁺ ion balances one SO₄²⁻ ion.'),
        $q('Why should flames be kept away while the zinc is reacting?', ['Hydrogen gas is flammable', 'Zinc sulphate explodes', 'Dilute acid catches fire', 'Oxygen is given off'], 'Hydrogen mixed with air can ignite.'),
    ],

    'f10-calcium-chloride' => [
        $q('How do you know that all the acid has reacted?', ['Fizzing stops and some solid remains', 'The mixture turns pink', 'The solid has all disappeared', 'The liquid becomes blue'], 'Leftover carbonate with no more fizzing means no acid is left.'),
        $q('The gas from this reaction can be tested with:', ['Lime water', 'A glowing splint', 'Damp red litmus', 'Anhydrous copper sulphate'], 'Carbon dioxide turns lime water milky.'),
        $q('Which acid is used to make calcium chloride?', ['Hydrochloric acid', 'Sulphuric acid', 'Nitric acid', 'Acetic acid'], 'Hydrochloric acid gives chlorides.'),
        $q('Limestone is mainly:', ['Calcium carbonate', 'Calcium oxide', 'Calcium hydroxide', 'Calcium sulphate'], 'Limestone, marble and chalk are forms of CaCO₃.'),
        $q('In the balanced equation, one mole of CaCO₃ reacts with how many moles of HCl?', ['2', '1', '3', '4'], 'CaCO₃ + 2HCl → CaCl₂ + CO₂ + H₂O.'),
        $q('After filtering, what must be done to get solid calcium chloride?', ['Evaporate water from the solution', 'Add more limestone', 'Filter the solution again', 'Add an indicator'], 'The salt is dissolved in the filtrate, so water has to be removed.'),
    ],

    'f10-bromine-water-test' => [
        $q('What colour is bromine water before the test?', ['Orange', 'Purple', 'Blue', 'Green'], 'Bromine water is orange to orange-brown.'),
        $q('Which of these would decolourise bromine water?', ['Ethene', 'Ethane', 'Methane', 'Propane'], 'Only ethene has a C=C double bond.'),
        $q('A saturated hydrocarbon has:', ['Only single carbon–carbon bonds', 'At least one double bond', 'At least one triple bond', 'No hydrogen atoms'], 'Saturated means no more atoms can be added.'),
        $q('Why does butter not readily decolourise bromine water?', ['It is mostly saturated fat', 'It contains too much salt', 'It is a solid metal compound', 'It has no carbon atoms'], 'Saturated fats have few double bonds for bromine to add to.'),
        $q('What colour is the mixture after bromine has reacted fully with an unsaturated oil?', ['Colourless', 'Dark brown', 'Purple', 'Bright red'], 'The bromine is used up, so its orange colour is lost.'),
        $q('Vegetable oil is turned into solid fat (ghee) by adding:', ['Hydrogen', 'Oxygen', 'Bromine', 'Water'], 'Hydrogen adds across the double bonds with a nickel catalyst.'),
    ],

    'f10-acetic-acid-reactions' => [
        $q('Which gas is given off when sodium reacts with acetic acid?', ['Hydrogen', 'Carbon dioxide', 'Oxygen', 'Chlorine'], '2CH₃COOH + 2Na → 2CH₃COONa + H₂.'),
        $q('Which test shows the gas from acetic acid and sodium carbonate?', ['Lime water turns milky', 'A burning splint pops', 'A glowing splint relights', 'Damp red litmus turns blue'], 'The gas is carbon dioxide.'),
        $q('The functional group in acetic acid is:', ['–COOH', '–OH only', '–CHO', '–NH₂'], 'Acetic acid is a carboxylic acid.'),
        $q('Why is sodium metal kept under oil?', ['It reacts with air and water', 'It evaporates in air', 'It dissolves in glass', 'Oil makes it more reactive'], 'Oil keeps oxygen and moisture away from the sodium.'),
        $q('Compared with hydrochloric acid, acetic acid is a:', ['Weak acid', 'Stronger acid', 'Strong base', 'Neutral liquid'], 'Acetic acid ionises only partly in water.'),
        $q('What colour does blue litmus turn in acetic acid?', ['Red', 'Green', 'White', 'It stays blue'], 'Acetic acid shows the usual acid test with litmus.'),
    ],

    'f10-dilute-hcl' => [
        $q('Which piece of apparatus is used to make up exactly 250 cm³ of solution?', ['Volumetric flask', 'Conical flask', 'Beaker', 'Test tube'], 'Its single mark shows the exact volume.'),
        $q('In M₁V₁ = M₂V₂, the letter M stands for:', ['Molarity', 'Mass', 'Moles', 'Molecular formula'], 'Molarity is the number of moles in 1 dm³ of solution.'),
        $q('The final reading at the mark should be taken at the:', ['Bottom of the meniscus', 'Top of the meniscus', 'Neck of the flask', 'Edge of the glass'], 'For clear solutions the bottom of the curve is read at eye level.'),
        $q('What volume of 2 M HCl is needed to make 100 cm³ of 0.5 M HCl?', ['25 cm³', '50 cm³', '10 cm³', '400 cm³'], 'V₁ = 0.5 × 100 ÷ 2 = 25 cm³.'),
        $q('Why should concentrated HCl be handled in a fume cupboard?', ['It gives off harmful fumes', 'It is highly flammable', 'It turns solid in air', 'It is changed by light'], 'Hydrogen chloride gas from the acid irritates the eyes and lungs.'),
        $q('How should the last few drops of water be added up to the mark?', ['With a dropper, slowly', 'Straight from the tap', 'With a large beaker', 'By pouring quickly'], 'Drop by drop, so that the mark is not passed.'),
    ],

    'f10-standardise-hcl' => [
        $q('Which indicator is used in this titration?', ['Phenolphthalein', 'Starch', 'Litmus paper', 'Potassium manganate(VII)'], 'It changes from pink in alkali to colourless.'),
        $q('Which apparatus measures exactly 10.0 cm³ of the NaOH solution?', ['Pipette', 'Beaker', 'Conical flask', 'Test tube'], 'A pipette delivers one fixed volume accurately.'),
        $q('10.0 cm³ of 0.1 M NaOH needs 12.5 cm³ of HCl. The molarity of the HCl is:', ['0.08 M', '0.125 M', '0.8 M', '1.25 M'], 'M = 0.1 × 10.0 ÷ 12.5 = 0.08 M.'),
        $q('Why is a white tile placed under the flask?', ['To see the colour change clearly', 'To keep the flask warm', 'To stop the flask slipping', 'To catch spilled acid'], 'A white background makes a faint pink easy to see.'),
        $q('Why is the titration repeated?', ['To get concordant readings', 'To use up all the acid', 'To warm the solution', 'To clean the burette'], 'Close readings show that the result can be trusted.'),
        $q('Too much acid is run in past the end point. The calculated molarity of the HCl will be:', ['Too low', 'Too high', 'Exactly right', 'Zero'], 'M = 0.1 × 10.0 ÷ V, so a volume that is too large gives a molarity that is too small.'),
    ],

    'f10-sodium-chloride-titration' => [
        $q('Which ions join to form water when HCl neutralises NaOH?', ['H⁺ and OH⁻', 'Na⁺ and Cl⁻', 'H⁺ and Cl⁻', 'Na⁺ and OH⁻'], 'H⁺ + OH⁻ → H₂O in every such neutralisation.'),
        $q('Why is an indicator needed in this titration?', ['Both solutions and the product are colourless', 'The salt will not form without it', 'It makes the reaction faster', 'It removes the extra acid'], 'Without an indicator nothing would be seen at the end point.'),
        $q('What is the pH of the solution at exact neutralisation of HCl with NaOH?', ['7', '1', '10', '14'], 'A strong acid and a strong alkali give a neutral salt solution.'),
        $q('How is solid salt obtained from the neutral solution?', ['By evaporating some water and cooling', 'By filtering it straight away', 'By adding more acid', 'By adding more indicator'], 'The salt is dissolved, so water must be removed first.'),
        $q('Which of these salts is also best made by titration?', ['Potassium chloride', 'Copper(II) sulphate', 'Zinc sulphate', 'Calcium chloride'], 'KOH and HCl are both soluble. The others are made with an excess of an insoluble solid.'),
        $q('If too much NaOH were left in the solution, the crystals would be:', ['Contaminated with alkali', 'Larger and purer', 'Blue in colour', 'Free from all water'], 'That is why exact volumes are found by titration.'),
    ],

    'f10-copper-sulphate-from-cuo' => [
        $q('What colour is copper(II) oxide powder?', ['Black', 'Blue', 'White', 'Green'], 'Black copper(II) oxide gives a blue solution as it reacts.'),
        $q('How do you know that the acid has been used up?', ['Black solid stays undissolved', 'The solution turns colourless', 'Bubbles of hydrogen appear', 'The beaker turns cold'], 'Extra copper(II) oxide has no acid left to react with.'),
        $q('Copper(II) oxide reacts with an acid to give a salt and water, so it is a:', ['Base', 'Acid', 'Salt', 'Reducing agent'], 'Many metal oxides are bases.'),
        $q('Why not use copper metal with dilute sulphuric acid instead?', ['Copper does not react with it', 'Copper reacts too violently', 'Copper is too soluble', 'Copper gives a different colour of salt'], 'Copper is below hydrogen in the reactivity series.'),
        $q('Why is the acid warmed while copper(II) oxide is added?', ['To make the reaction faster', 'To turn the acid into a gas', 'To melt the copper(II) oxide', 'To remove the blue colour'], 'Warm particles collide more often and with more energy.'),
        $q('The solid left on the filter paper is:', ['Excess copper(II) oxide', 'Copper(II) sulphate crystals', 'Sulphur', 'Copper metal'], 'Copper(II) sulphate is dissolved and passes through as the filtrate.'),
    ],

    'f10-metal-reactivity' => [
        $q('Which metal gives bubbles most slowly but does react with dilute HCl?', ['Iron', 'Magnesium', 'Zinc', 'Copper'], 'Iron reacts slowly. Copper does not react at all.'),
        $q('Which order shows decreasing reactivity?', ['Mg > Zn > Fe > Cu', 'Cu > Fe > Zn > Mg', 'Zn > Mg > Cu > Fe', 'Fe > Zn > Mg > Cu'], 'The faster the bubbles, the more reactive the metal.'),
        $q('Why should the same acid be used in every tube?', ['So only the metal is different', 'So the tubes stay the same colour', 'So copper starts to react', 'So no gas is given off'], 'It is a fair test: one variable is changed and the rest are kept the same.'),
        $q('Zinc is placed in copper(II) sulphate solution. What happens?', ['Copper is displaced', 'Nothing happens', 'Zinc turns into copper', 'Chlorine is given off'], 'Zinc is more reactive, so it takes the place of copper in the solution.'),
        $q('Which salt forms when magnesium reacts with dilute HCl?', ['Magnesium chloride', 'Magnesium oxide', 'Magnesium sulphate', 'Magnesium carbonate'], 'Mg + 2HCl → MgCl₂ + H₂.'),
        $q('Why is iron coated with zinc (galvanised)?', ['Zinc is more reactive and corrodes first', 'Zinc is less reactive than copper', 'Zinc makes iron lighter', 'Zinc makes iron rust evenly'], 'The zinc protects the iron, even if the coating is scratched.'),
    ],

    // ── Class 11 ─────────────────────────────────────────────────────────────

    'p11-separate-salt-sand' => [
        $q('Which property lets salt be separated from sand?', ['Salt dissolves in water and sand does not', 'Salt is magnetic and sand is not', 'Sand boils at a lower temperature', 'Sand melts in warm water'], 'The method depends on a difference in solubility.'),
        $q('The solid left on the filter paper is the:', ['Residue', 'Filtrate', 'Distillate', 'Solvent'], 'Here the residue is sand.'),
        $q('Why is the sand washed with a little water on the filter paper?', ['To remove salt solution clinging to it', 'To make the sand dissolve', 'To cool the filter paper', 'To make the paper stronger'], 'Washing recovers more salt and leaves the sand clean.'),
        $q('Why should the liquid level stay below the top edge of the filter paper?', ['So solid cannot slip past the paper', 'So the water does not evaporate', 'So the paper stays dry', 'So the salt crystallises on the paper'], 'Liquid going over the edge would carry unfiltered solid with it.'),
        $q('How is salt recovered from the filtrate?', ['By evaporation and crystallisation', 'By filtering it again', 'By using a magnet', 'By adding more sand'], 'Water is evaporated and the salt crystallises on cooling.'),
        $q('Separating salt and sand in this way is:', ['A physical process', 'A chemical reaction', 'A neutralisation', 'A redox process'], 'No new substance is formed.'),
    ],

    'p11-simple-distillation' => [
        $q('The liquid collected in the receiver is called the:', ['Distillate', 'Residue', 'Filtrate', 'Solute'], 'It is the condensed vapour.'),
        $q('Which two changes of state take place, in order?', ['Evaporation, then condensation', 'Condensation, then evaporation', 'Melting, then freezing', 'Freezing, then sublimation'], 'Water boils to vapour, then the condenser turns it back to liquid.'),
        $q('Where should the thermometer bulb be placed?', ['Level with the side arm', 'At the bottom of the flask', 'Inside the receiver', 'Above the stopper'], 'There it measures the temperature of the vapour going to the condenser.'),
        $q('Why does salt not pass over with the water?', ['Its boiling point is far higher', 'It reacts with the glass', 'It is lighter than steam', 'It is trapped in the thermometer'], 'Sodium chloride does not vaporise anywhere near 100 °C.'),
        $q('Why must boiling chips not be added to a liquid that is already very hot?', ['It may boil over suddenly', 'The chips would dissolve', 'The liquid would freeze', 'The thermometer would break'], 'The chips give bubbles a place to form, and a hot liquid can erupt.'),
        $q('For which mixture is simple distillation NOT suitable?', ['Two liquids with close boiling points', 'Salt dissolved in water', 'Copper sulphate solution', 'Sugar dissolved in water'], 'Liquids with close boiling points need fractional distillation.'),
    ],

    'p11-fractional-distillation' => [
        $q('What does the fractionating column provide?', ['A large surface for repeated condensation and evaporation', 'A supply of cold water for the flask', 'A way to add more ethanol', 'A filter for solid impurities'], 'Each cycle makes the rising vapour richer in the lower-boiling liquid.'),
        $q('When should the receiver be changed?', ['When the temperature rises above 78 °C', 'As soon as heating starts', 'When the column becomes warm', 'When the flask is empty'], 'Most of the ethanol has then distilled over.'),
        $q('Ethanol and water are described as miscible because they:', ['Mix in all proportions', 'Form two layers', 'React violently', 'Have the same boiling point'], 'Miscible liquids form a single layer.'),
        $q('Which industry separates crude oil by this method?', ['Petroleum refining', 'Cement making', 'Steel making', 'Glass making'], 'Crude oil is separated into fractions by boiling range.'),
        $q('Where in the fractionating column is the temperature lowest?', ['At the top', 'At the bottom', 'In the middle', 'It is the same all the way up'], 'The column cools with height, so higher-boiling vapour condenses and falls back.'),
        $q('Why should ethanol not be heated with a naked flame close to its vapour?', ['Ethanol vapour is flammable', 'Ethanol turns into water', 'Ethanol freezes quickly', 'Ethanol gives off chlorine'], 'A water bath or electric heater is safer.'),
    ],

    'p11-paper-chromatography' => [
        $q('A spot moves 4 cm while the solvent moves 10 cm. The Rf value is:', ['0.4', '2.5', '6', '40'], 'Rf = 4 ÷ 10 = 0.4.'),
        $q('Why must the spot be above the solvent level at the start?', ['Otherwise it would dissolve into the solvent', 'Otherwise it would dry too fast', 'Otherwise the paper would tear', 'Otherwise the solvent would not rise'], 'The sample would wash off into the beaker instead of travelling up the paper.'),
        $q('Rf values have:', ['No units', 'Units of cm', 'Units of g/cm³', 'Units of mol/dm³'], 'It is one distance divided by another.'),
        $q('The solvent climbs the paper by:', ['Capillary action', 'Magnetism', 'Evaporation only', 'Osmosis'], 'The liquid is drawn up through the tiny gaps between fibres.'),
        $q('Why is the solvent front marked as soon as the paper is taken out?', ['The solvent evaporates and the line is lost', 'The spots change colour quickly', 'The paper grows longer when dry', 'The pencil line disappears'], 'The front must be known to work out Rf.'),
        $q('A component that is held more strongly by the stationary phase will:', ['Move a shorter distance', 'Move further than the solvent', 'Always stay on the base line', 'Turn into the solvent'], 'Stronger attraction to the stationary phase gives a smaller Rf.'),
    ],

    'p11-standardise-naoh-game' => [
        $q('What colour change shows the end point when HCl is run into NaOH with phenolphthalein?', ['Pink to colourless', 'Colourless to blue', 'Yellow to red', 'Blue to orange'], 'Phenolphthalein is pink in alkali and loses its colour at the end point.'),
        $q('With what should the burette be rinsed just before filling?', ['The acid it will hold', 'The NaOH solution', 'Tap water', 'The indicator'], 'Water left in the burette would dilute the acid.'),
        $q('Why is NaOH not used as a primary standard?', ['It absorbs water and CO₂ from the air', 'It is not soluble in water', 'It has no fixed formula', 'It is coloured'], 'Its exact mass cannot be known, so the solution must be standardised.'),
        $q('25.0 cm³ of NaOH needs 20.0 cm³ of 0.10 M HCl. The molarity of the NaOH is:', ['0.080 M', '0.125 M', '0.100 M', '0.050 M'], '0.10 × 20.0 ÷ 25.0 = 0.080 M.'),
        $q('Which readings would be used to work out the mean volume?', ['20.1 and 20.0 cm³', '20.0 and 21.5 cm³', '19.0 and 20.4 cm³', '22.0 and 20.0 cm³'], 'Concordant readings agree within 0.1 cm³.'),
        $q('Does rinsing the conical flask with distilled water change the result?', ['No, the moles of NaOH stay the same', 'Yes, it adds more NaOH', 'Yes, it removes all the HCl', 'Yes, it doubles the volume of acid'], 'Water dilutes the alkali but does not change how many moles there are.'),
    ],

    'p11-acid-radicals' => [
        $q('Which radical fizzes with dilute acid and gives a gas that turns lime water milky?', ['Carbonate', 'Chloride', 'Sulphate', 'Nitrate'], 'CO₃²⁻ + 2H⁺ → CO₂ + H₂O.'),
        $q('Silver chloride precipitate is:', ['White', 'Cream', 'Yellow', 'Blue'], 'White for chloride, cream for bromide, yellow for iodide.'),
        $q('A yellow precipitate with silver nitrate shows:', ['Iodide', 'Chloride', 'Sulphate', 'Carbonate'], 'Silver iodide, AgI, is yellow.'),
        $q('Which reagent is used to test for sulphate ions?', ['Barium nitrate', 'Silver nitrate', 'Lime water', 'Sodium hydroxide'], 'Ba²⁺ and SO₄²⁻ form insoluble white barium sulphate.'),
        $q('Why must hydrochloric acid not be used to acidify before the silver nitrate test?', ['It would add chloride ions', 'It would remove silver metal', 'It would turn the salt blue', 'It would give off ammonia'], 'The added chloride would itself give a white precipitate.'),
        $q('Which silver halide dissolves easily in dilute aqueous ammonia?', ['Silver chloride', 'Silver bromide', 'Silver iodide', 'None of these three'], 'AgCl dissolves in dilute ammonia; AgBr needs concentrated ammonia and AgI does not dissolve.'),
    ],

    'p11-basic-radicals' => [
        $q('A blue precipitate with sodium hydroxide shows:', ['Cu²⁺', 'Fe³⁺', 'Al³⁺', 'Ca²⁺'], 'Copper(II) hydroxide is blue.'),
        $q('With excess aqueous ammonia, copper(II) hydroxide gives a:', ['Deep blue solution', 'Colourless solution', 'Brown precipitate', 'Yellow solution'], 'A soluble copper–ammonia complex ion forms.'),
        $q('Which test tells Al³⁺ from Zn²⁺?', ['Adding excess aqueous ammonia', 'Adding excess sodium hydroxide', 'Adding dilute nitric acid', 'Adding distilled water'], 'Both hydroxides dissolve in excess NaOH, but only zinc hydroxide dissolves in excess ammonia.'),
        $q('How is ammonia gas recognised in the ammonium test?', ['It turns damp red litmus blue', 'It turns lime water milky', 'It relights a glowing splint', 'It bleaches damp litmus'], 'Ammonia is an alkaline gas.'),
        $q('Which ion gives a white precipitate that does NOT dissolve in excess NaOH?', ['Ca²⁺', 'Al³⁺', 'Zn²⁺', 'Cu²⁺'], 'Aluminium and zinc hydroxides dissolve in excess; copper(II) hydroxide is blue.'),
        $q('Hydroxides that react with both acids and alkalis, such as Al(OH)₃, are:', ['Amphoteric', 'Neutral', 'Anhydrous', 'Isotopic'], 'That is why Al(OH)₃ dissolves in excess NaOH.'),
    ],

    'f11-aspirin-synthesis' => [
        $q('Which by-product forms along with aspirin?', ['Acetic acid', 'Water', 'Ethanol', 'Hydrogen'], 'Salicylic acid + acetic anhydride → aspirin + acetic acid.'),
        $q('Why is the mixture cooled in an ice bath?', ['Aspirin is less soluble when cold, so it crystallises', 'Aspirin burns at room temperature', 'The catalyst only works when frozen', 'Cooling turns acetic acid into aspirin'], 'Cooling brings more of the product out of solution.'),
        $q('2.0 g of aspirin is obtained and the theoretical yield is 2.5 g. The percent yield is:', ['80 %', '125 %', '50 %', '20 %'], '2.0 ÷ 2.5 × 100 = 80 %.'),
        $q('The reactant that is used up first is called the:', ['Limiting reactant', 'Excess reactant', 'Catalyst', 'Solvent'], 'It decides how much product can form.'),
        $q('What happens to a catalyst by the end of the reaction?', ['It is not used up', 'It becomes part of the aspirin', 'It turns into salicylic acid', 'It leaves as a gas'], 'A catalyst speeds up the reaction without being consumed.'),
        $q('Which technique separates the aspirin crystals from the liquid?', ['Filtration', 'Distillation', 'Chromatography', 'Titration'], 'The solid crystals stay on the filter paper.'),
    ],

    // ── Class 12 ─────────────────────────────────────────────────────────────

    'f12-oxidising-reducing-agents' => [
        $q('What is the oxidation number of Mn in MnO₄⁻?', ['+7', '+4', '+2', '−1'], 'x + 4(−2) = −1, so x = +7.'),
        $q('How many electrons does each MnO₄⁻ ion accept in acidic solution?', ['5', '2', '3', '7'], 'Manganese goes from +7 to +2, a gain of five electrons.'),
        $q('A reducing agent is a substance that:', ['Donates electrons', 'Accepts electrons', 'Loses protons only', 'Has no oxidation number'], 'It donates electrons and is itself oxidised.'),
        $q('In the reaction, Fe²⁺ is oxidised to Fe³⁺. Its oxidation number:', ['Increases by 1', 'Decreases by 1', 'Increases by 5', 'Does not change'], 'It goes from +2 to +3.'),
        $q('Why is dilute sulphuric acid added to the mixture?', ['To supply the H⁺ ions the reaction needs', 'To act as the reducing agent', 'To give the purple colour', 'To remove iron from the solution'], 'The equation needs 8 H⁺ for each MnO₄⁻.'),
        $q('In Zn + Cu²⁺ → Zn²⁺ + Cu, the oxidising agent is:', ['Cu²⁺', 'Zn', 'Zn²⁺', 'Cu'], 'Cu²⁺ accepts two electrons from zinc.'),
    ],

    'f12-dissolved-oxygen' => [
        $q('Which indicator is used in the thiosulphate titration?', ['Starch', 'Phenolphthalein', 'Methyl orange', 'Litmus'], 'Starch gives a blue-black colour with iodine.'),
        $q('At the end point, the starch mixture changes from:', ['Blue-black to colourless', 'Colourless to pink', 'Yellow to orange', 'Purple to green'], 'All the iodine has reacted with thiosulphate.'),
        $q('Why is dissolved oxygen important in a river?', ['Fish and other water life need it', 'It makes the water salty', 'It keeps the water frozen', 'It removes all minerals'], 'A low value is a sign of pollution and harms living things.'),
        $q('What happens to dissolved oxygen as water gets warmer?', ['It decreases', 'It increases', 'It stays the same', 'It turns into ozone'], 'Gases are less soluble in warm water.'),
        $q('In the last step, iodine is converted by thiosulphate into:', ['Iodide ions', 'Iodate ions', 'Oxygen gas', 'Manganese dioxide'], 'I₂ + 2S₂O₃²⁻ → 2I⁻ + S₄O₆²⁻.'),
        $q('A sample uses 0.004 mol of thiosulphate. How many moles of O₂ did it contain?', ['0.001 mol', '0.004 mol', '0.002 mol', '0.016 mol'], 'Four moles of S₂O₃²⁻ match one mole of O₂, so 0.004 ÷ 4 = 0.001 mol.'),
    ],

    'f12-partition-coefficient' => [
        $q('The two solvents used for partition must be:', ['Immiscible', 'Miscible', 'Both coloured', 'Both acids'], 'They must form two separate layers.'),
        $q('Which apparatus is used to separate the two layers?', ['Separating funnel', 'Burette', 'Volumetric flask', 'Distillation flask'], 'The lower layer is run off through the tap.'),
        $q('Why is the tap opened from time to time while shaking the funnel?', ['To release the pressure of the vapour', 'To let air mix with the solute', 'To cool the two layers', 'To drain off the solute'], 'Volatile solvents build up pressure inside the funnel.'),
        $q('Which acid is used to titrate the methylamine left in the water layer?', ['Hydrochloric acid', 'Acetic anhydride', 'Carbonic acid', 'Citric acid'], 'Methylamine is a base, so it is titrated with standard HCl.'),
        $q('[Solute] is 0.20 M in the organic layer and 0.05 M in water. Kpc is:', ['4', '0.25', '0.01', '0.15'], 'Kpc = 0.20 ÷ 0.05 = 4.'),
        $q('For the same total volume of solvent, extraction is more efficient when it is done in:', ['Several small portions', 'One large portion', 'A completely dry funnel', 'The dark'], 'Repeated extraction removes more solute than a single one.'),
    ],

    'f12-iron-tablet-titration' => [
        $q('How many moles of Fe²⁺ react with one mole of MnO₄⁻?', ['5', '1', '2', '8'], 'MnO₄⁻ + 5Fe²⁺ + 8H⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O.'),
        $q('Which acid is suitable for acidifying the iron(II) solution?', ['Dilute sulphuric acid', 'Dilute hydrochloric acid', 'Concentrated nitric acid', 'Acetic anhydride'], 'HCl would itself be oxidised by MnO₄⁻, and nitric acid would oxidise Fe²⁺.'),
        $q('A titration uses 0.0002 mol of MnO₄⁻. How many moles of Fe²⁺ were present?', ['0.0010 mol', '0.0002 mol', '0.00004 mol', '0.0050 mol'], '5 × 0.0002 = 0.0010 mol.'),
        $q('Why should the titration be done soon after the solution is made?', ['Air slowly oxidises Fe²⁺ to Fe³⁺', 'Fe²⁺ slowly turns into manganese', 'The solution slowly freezes', 'The tablet forms again'], 'Oxidised iron would not react with the permanganate, so the result would be too low.'),
        $q('Why does the body need iron?', ['To make haemoglobin', 'To make tooth enamel', 'To make stomach acid', 'To digest fats'], 'Haemoglobin in red blood cells carries oxygen.'),
        $q('Where is the potassium manganate(VII) solution placed?', ['In the burette', 'In the pipette', 'In the conical flask', 'In the evaporating dish'], 'It is run from the burette into the iron(II) solution.'),
    ],

    'f12-forensic-ink' => [
        $q('A dye moves 6.0 cm and the solvent moves 8.0 cm. Its Rf is:', ['0.75', '1.33', '0.48', '14'], 'Rf = 6.0 ÷ 8.0 = 0.75.'),
        $q('The three ink spots are placed on the same sheet so that:', ['All run under the same conditions', 'The spots can mix together', 'Less solvent is needed for each', 'The paper does not move'], 'The same paper, solvent and time make a fair comparison.'),
        $q('Ink from the note gives three spots and suspect A\'s pen gives two. This suggests that:', ['Suspect A\'s pen did not write the note', 'Suspect A\'s pen wrote the note', 'The solvent was impure', 'All inks have the same dyes'], 'A different pattern of spots means a different mixture of dyes.'),
        $q('Why is the start line drawn in pencil and not in ink?', ['Ink would dissolve and add its own spots', 'Ink is too light to see', 'Pencil helps the solvent to rise', 'Pencil dissolves and marks the front'], 'Graphite does not dissolve in the solvent.'),
        $q('Does a matching pattern prove who wrote the note?', ['No, many pens contain the same ink', 'Yes, every pen has its own unique ink', 'Yes, if there are more than two spots', 'No, because Rf values are random'], 'It shows the inks agree. Other evidence is needed to name the writer.'),
        $q('The stationary phase in paper chromatography is:', ['Water held in the paper fibres', 'The solvent moving up', 'The pencil line', 'The air in the tank'], 'The dyes share themselves between this water and the moving solvent.'),
    ],

    'p12-aldehyde-ketone-tests' => [
        $q('What is seen when an aldehyde is warmed with Tollens\' reagent?', ['A silver mirror', 'A brick-red precipitate', 'A purple solution', 'A white gas'], 'Ag⁺ is reduced to silver metal, which coats the glass.'),
        $q('The brick-red precipitate in Fehling\'s test is:', ['Copper(I) oxide', 'Copper(II) oxide', 'Copper metal', 'Copper(II) sulphate'], 'Cu²⁺ is reduced to Cu₂O.'),
        $q('In Tollens\' test the aldehyde is:', ['Oxidised to a carboxylic acid salt', 'Reduced to an alcohol', 'Changed into a ketone', 'Left unchanged'], 'RCHO becomes RCOO⁻ in the alkaline solution.'),
        $q('Which of these gives a silver mirror?', ['Ethanal', 'Propanone', 'Butanone', 'Ethane'], 'Ethanal is an aldehyde. Propanone and butanone are ketones.'),
        $q('Which functional group do aldehydes and ketones share?', ['Carbonyl, C=O', 'Hydroxyl, –OH', 'Carboxyl, –COOH', 'Amino, –NH₂'], '2,4-DNPH reacts with the carbonyl group, so both give a positive test.'),
        $q('Compound X gives an orange precipitate with 2,4-DNPH but no silver mirror. X is:', ['A ketone', 'An aldehyde', 'An alcohol', 'A carboxylic acid'], 'It has a C=O group but is not oxidised by mild reagents.'),
    ],

    // ── Board practical list, Classes 9 and 10 ───────────────────────────────

    'n9-naphthalene-melting-point' => [
        $q('The temperature at which a solid turns into a liquid is its:', ['Melting point', 'Boiling point', 'Flash point', 'Density'], 'At the melting point the solid and the liquid exist together.'),
        $q('Why is the water bath heated slowly near 75 °C?', ['So the thermometer and the powder keep the same temperature', 'So the water does not run out', 'So the powder dissolves', 'So the thermometer does not melt'], 'With fast heating the thermometer runs ahead of the powder.'),
        $q('How much powder is needed in the capillary tube?', ['A few millimetres', 'A full tube', 'Half a beaker', 'One gram'], 'A small, tightly packed amount melts evenly.'),
        $q('While a pure solid is melting, its temperature:', ['Stays the same', 'Rises quickly', 'Falls to zero', 'Rises and falls'], 'The heat goes into breaking up the solid, not into raising the temperature.'),
        $q('A sample melts between 70 °C and 76 °C. It is probably:', ['Impure naphthalene', 'Pure naphthalene', 'Pure water', 'Sand'], 'A lower melting point spread over a range is a sign of impurities.'),
        $q('What everyday thing is naphthalene used in?', ['Mothballs', 'Bread', 'Pencils', 'Table salt'], 'Its strong-smelling vapour keeps moths away from clothes.'),
    ],
    'n9-ethanol-boiling-point' => [
        $q('The boiling point is read when the bubbles stop and:', ['Ethanol enters the capillary tube', 'The water freezes', 'The thermometer breaks', 'The tube is empty'], 'At that moment the vapour pressure equals the air pressure.'),
        $q('The first few slow bubbles from the capillary tube are:', ['Air', 'Ethanol vapour', 'Steam', 'Hydrogen'], 'Air in the tube expands as it warms and escapes first.'),
        $q('On a high mountain ethanol would boil:', ['Below 78 °C', 'Above 100 °C', 'At exactly 78 °C', 'Not at all'], 'Air pressure is lower there, so a liquid boils at a lower temperature.'),
        $q('Ethanol and water: which evaporates faster at room temperature?', ['Ethanol', 'Water', 'Both the same', 'Neither evaporates'], 'Ethanol has weaker forces between its molecules and a lower boiling point.'),
        $q('Ethanol catches fire in the lab. What is the best first step?', ['Move away and tell the teacher at once', 'Blow on it', 'Pour on more ethanol', 'Pick up the tube'], 'Keep clear and let the teacher deal with it.'),
        $q('Ethyl alcohol is another name for:', ['Ethanol', 'Methanol', 'Ethanoic acid', 'Ethane'], 'Both names mean C₂H₅OH.'),
    ],
    'n9-naphthalene-sublimation' => [
        $q('The change of vapour straight back into a solid is called:', ['Deposition', 'Evaporation', 'Melting', 'Filtration'], 'It is the opposite of sublimation.'),
        $q('Why do crystals form on the funnel and not in the dish?', ['The funnel is cooler', 'The funnel is hotter', 'The funnel is wet', 'The funnel is made of sand'], 'Vapour turns back into a solid on a cool surface.'),
        $q('Why must the heating be gentle?', ['Naphthalene vapour can catch fire', 'Sand melts easily', 'The dish is made of paper', 'The funnel would freeze'], 'Its vapour is flammable, and strong heat drives it out of the funnel.'),
        $q('The solid collected on the funnel is called the:', ['Sublimate', 'Filtrate', 'Distillate', 'Residue'], 'What sublimes and collects is the sublimate.'),
        $q('Sublimation is what kind of change for naphthalene?', ['Physical', 'Chemical', 'Nuclear', 'Permanent'], 'It is still naphthalene, before and after.'),
        $q('Which of these does NOT sublime?', ['Common salt', 'Naphthalene', 'Iodine', 'Dry ice'], 'Common salt melts, at about 801 °C.'),
    ],
    'n9-ammonium-chloride-sublimation' => [
        $q('What colour is solid ammonium chloride?', ['White', 'Blue', 'Yellow', 'Black'], 'It is a white solid, before heating and after it forms again.'),
        $q('Why must the test tube be dry?', ['Water running onto hot glass could crack it', 'Water makes the solid explode', 'Water turns the solid blue', 'Water puts out the burner'], 'Drops of water on hot glass cool it suddenly and can break it.'),
        $q('The sign ⇌ in NH₄Cl ⇌ NH₃ + HCl means the reaction is:', ['Reversible', 'Very fast', 'Impossible', 'Finished'], 'It goes one way on heating and the other way on cooling.'),
        $q('Which gas from heated ammonium chloride turns damp red litmus blue?', ['Ammonia', 'Hydrogen chloride', 'Oxygen', 'Nitrogen'], 'Ammonia is a basic gas.'),
        $q('Which mixture could be separated by heating like this?', ['Ammonium chloride and sand', 'Sand and salt', 'Salt and sugar', 'Iron and sand'], 'Only the ammonium chloride leaves the bottom of the tube.'),
        $q('Which way should the mouth of a heated test tube point?', ['Away from everyone', 'Towards your face', 'Towards a friend', 'Into the flame'], 'Hot fumes can come out of the mouth.'),
    ],
    'n9-alcohol-water-distillation' => [
        $q('The liquid collected in the receiver is called the:', ['Distillate', 'Residue', 'Filtrate', 'Sublimate'], 'What distils over is the distillate.'),
        $q('What is left in the flask at the end is mostly:', ['Water', 'Ethanol', 'Air', 'Salt'], 'Water boils at 100 °C, so most of it stays behind.'),
        $q('Two liquids that mix completely are called:', ['Miscible', 'Immiscible', 'Insoluble', 'Solid'], 'Alcohol and water are miscible.'),
        $q('Where does cold water enter the condenser?', ['At the bottom', 'At the top', 'Through the thermometer', 'Through the flask'], 'Then the jacket stays full of cold water.'),
        $q('Why is the receiver kept away from the flame?', ['Ethanol is flammable', 'Ethanol freezes easily', 'Glass is flammable', 'Water would burn'], 'The liquid and its vapour can catch fire.'),
        $q('The distillate from alcohol and water is:', ['Mostly ethanol with a little water', 'Completely pure ethanol', 'Pure water', 'Salt water'], 'A little water always comes over with the ethanol.'),
    ],
    'n9-sodium-carbonate-solution' => [
        $q('A solution whose exact concentration is known is called a:', ['Standard solution', 'Saturated solution', 'Weak solution', 'Suspension'], 'It can be used to find the concentration of another solution.'),
        $q('The molar mass of Na₂CO₃ (Na 23, C 12, O 16) is:', ['106 g/mol', '83 g/mol', '51 g/mol', '100 g/mol'], '(2 × 23) + 12 + (3 × 16) = 106.'),
        $q('Water is added past the mark by mistake. The solution is now:', ['Weaker than 0.1 M', 'Stronger than 0.1 M', 'Exactly 0.1 M', 'Solid'], 'The same solute is spread through more solution.'),
        $q('Where is the reading taken on a curved water surface?', ['At the bottom of the curve', 'At the top edge', 'At the stopper', 'Anywhere'], 'The bottom of the meniscus sits on the mark.'),
        $q('How much Na₂CO₃ makes 250 cm³ of a 0.1 M solution?', ['2.65 g', '1.06 g', '10.6 g', '26.5 g'], '0.1 × 106 × 0.25 dm³ = 2.65 g.'),
        $q('Why is distilled water used and not tap water?', ['Tap water has dissolved salts in it', 'Tap water is too cold', 'Distilled water is coloured', 'Tap water is an acid'], 'Other salts would make the solution impure.'),
    ],
    'n10-flame-test' => [
        $q('Which ion gives a brick red flame?', ['Ca²⁺', 'Ba²⁺', 'Na⁺', 'K⁺'], 'Calcium gives a brick red flame.'),
        $q('Barium salts colour a flame:', ['Pale green', 'Golden yellow', 'Lilac', 'Brick red'], 'It is often called apple green.'),
        $q('The colour in a flame test comes from:', ['Electrons falling back to lower energy levels', 'The wire burning', 'The salt melting', 'Smoke in the flame'], 'The energy they lose is given out as light of a fixed colour.'),
        $q('Why is the wire cleaned before each new salt?', ['So the last salt does not give a false colour', 'To make the wire longer', 'To cool the flame', 'To save acid'], 'Even a trace of sodium gives a strong yellow.'),
        $q('Which Bunsen flame is used for the test?', ['A hot, almost colourless flame', 'A yellow, smoky flame', 'A candle flame', 'No flame'], 'A yellow flame would hide the colours.'),
        $q('Copper(II) ions give a flame that is:', ['Blue-green', 'Lilac', 'Brick red', 'Golden yellow'], 'Copper salts are used for blue-green fireworks.'),
    ],
    'n10-sodium-carbonate-molarity' => [
        $q('Which solution goes in the burette?', ['0.1 M HCl', 'Sodium carbonate', 'Methyl orange', 'Distilled water'], 'The standard acid is run in from the burette.'),
        $q('Why is phenolphthalein not used here?', ['It changes when only half the carbonate has reacted', 'It is a strong acid', 'It has no colour in any solution', 'It reacts with glass'], 'It fades at the hydrogencarbonate stage, before the reaction is complete.'),
        $q('Titres of 19.6, 19.5 and 19.6 cm³ are called:', ['Concordant', 'Saturated', 'Impure', 'Neutral'], 'They agree closely, so their mean can be trusted.'),
        $q('Why is an air bubble in the burette jet a problem?', ['It makes the volume reading wrong', 'It makes the acid stronger', 'It turns the indicator blue', 'It cools the acid'], 'If it leaves during the titration, it is counted as acid.'),
        $q('Which piece of glassware measures exactly 10 cm³ of solution into the flask?', ['A pipette', 'A beaker', 'A test tube', 'A funnel'], 'A pipette delivers one exact volume.'),
        $q('A 0.098 M Na₂CO₃ solution holds how many grams in 1 dm³ (106 g/mol)?', ['About 10.4 g', 'About 1.04 g', 'About 106 g', 'About 98 g'], '0.098 × 106 = 10.388, which is about 10.4 g.'),
    ],
];
