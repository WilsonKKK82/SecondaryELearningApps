import React, { useContext, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BookOpen, CheckCircle, ClipboardList, PlayCircle, Sparkles } from 'lucide-react-native';
import AIAnswerRenderer from '../components/AIAnswerRenderer';
import { AuthContext } from '../auth/AuthContext';
import { expoDesign } from '../constants/expoDesign';
import MathText from '../components/MathText';
import StateIllustration from '../components/StateIllustration';
import { resolveBackendResourceUrl } from '../utils/resourceStorage';
import { getTopicCategoryFromTopic, getTopicIconComponent } from '../utils/topicIcons';

const { color, radius, shadowWhisper } = expoDesign;

function normalizeUrl(url) {
  const value = String(url || '').trim();
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://')) {
    return value;
  }
  return `https://${value}`;
}

function isLinearEquationsTopic(content, fallbackTopicName) {
  const source = `${content?.topic_name || ''} ${content?.topic_code || ''} ${fallbackTopicName || ''}`.toLowerCase();
  return source.includes('linear equation');
}

const KSSM_LEARNING_LIBRARY = {
  functions: {
    title: 'Functions',
    form: 'Form 4',
    chapter: 'Chapter 1',
    subject: 'Additional Mathematics',
    learningOutcome: 'Understand functions, function notation, domain, range, and function values.',
    concept: [
      'A function is a relation where each input has exactly one output.',
      'Function notation such as f(x) means the output value of the function when the input is x.',
      'To find f(a), substitute x = a into the function rule and simplify the expression.',
    ],
    formulas: [
      'f(x) = expression involving x',
      'f(a) means substitute x = a',
      'A function must give one output for each input value.',
    ],
    workedExample: {
      title: 'Find the value of a function',
      question: 'Given f(x) = 2x + 3, find f(4).',
      steps: [
        'Substitute x = 4 into the function.',
        'f(4) = 2(4) + 3',
        'f(4) = 8 + 3',
        'f(4) = 11',
      ],
      finalAnswer: 'f(4) = 11',
    },
    commonMistake: {
      mistake: 'Treating f(x) as f multiplied by x.',
      correction: 'f(x) means the value of the function at input x, not multiplication.',
    },
    practice: [
      'Given f(x) = 3x - 2, find f(5).',
      'Given g(x) = x² + 1, find g(3).',
      'If h(x) = 4x + 7, find h(2).',
    ],
  },
  quadratic: {
    title: 'Quadratic Functions',
    form: 'Form 4',
    chapter: 'Chapter 2',
    subject: 'Additional Mathematics',
    learningOutcome: 'Solve quadratic equations and interpret the shape and key features of quadratic graphs.',
    concept: [
      'A quadratic function has the form y = ax² + bx + c, where a is not zero.',
      'The graph is a parabola. If a > 0, the parabola opens upward; if a < 0, it opens downward.',
      'We can solve a quadratic equation by factorisation, completing the square, or using the quadratic formula.',
    ],
    formulas: [
      'y = ax² + bx + c',
      'x = (-b ± √(b² - 4ac)) / 2a',
      'Discriminant: b² - 4ac',
    ],
    workedExample: {
      title: 'Solve a quadratic equation',
      question: 'Solve x² - 5x + 6 = 0.',
      steps: [
        'Factor the left side: (x - 2)(x - 3) = 0',
        'Set each factor equal to zero: x - 2 = 0 or x - 3 = 0',
        'So the solutions are x = 2 and x = 3',
      ],
      finalAnswer: 'x = 2 or x = 3',
    },
    commonMistake: {
      mistake: 'Writing only one solution after factorising.',
      correction: 'A product is zero only when one factor is zero, so check both factors.',
    },
    practice: [
      'Solve x² - 7x + 12 = 0.',
      'Solve x² + 4x - 5 = 0.',
      'Find the axis of symmetry for y = x² - 6x + 7.',
    ],
  },
  systems: {
    title: 'Systems of Equations',
    form: 'Form 4',
    chapter: 'Chapter 3',
    subject: 'Additional Mathematics',
    learningOutcome: 'Solve simultaneous equations in two variables using algebraic methods.',
    concept: [
      'A system of equations contains two or more equations with the same variables.',
      'The solution is the value of each variable that satisfies both equations at the same time.',
      'Common methods are substitution and elimination, and both are tested in SPM.',
    ],
    formulas: [
      'Solve by substitution: express one variable in terms of the other.',
      'Solve by elimination: add or subtract equations to remove one variable.',
      'Check the final answer in both original equations.',
    ],
    workedExample: {
      title: 'Solve by elimination',
      question: 'Solve the system: x + y = 10 and x - y = 2.',
      steps: [
        'Add the two equations: 2x = 12',
        'x = 6',
        'Substitute x = 6 into x + y = 10: 6 + y = 10',
        'y = 4',
      ],
      finalAnswer: 'x = 6 and y = 4',
    },
    commonMistake: {
      mistake: 'Forgetting to substitute back after solving one variable.',
      correction: 'Once one variable is found, substitute it into an original equation to get the other value.',
    },
    practice: [
      'Solve x + y = 12 and x - y = 4.',
      'Solve 2x + y = 11 and x - y = 1.',
      'Solve 3x + 2y = 17 and x - y = 1.',
    ],
  },
  indices: {
    title: 'Indices, Surds and Logarithms',
    form: 'Form 4',
    chapter: 'Chapter 4',
    subject: 'Additional Mathematics',
    learningOutcome: 'Use index laws, simplify surds, and solve logarithmic equations correctly.',
    concept: [
      'Indices show repeated multiplication, while surds are expressions involving roots such as √2 that cannot be simplified fully.',
      'Logarithms are the inverse of indices and help solve equations where the variable is in the exponent.',
      'The law used depends on the structure of the expression, so simplify before solving.',
    ],
    formulas: [
      'a^m × a^n = a^(m+n)',
      'a^m / a^n = a^(m-n)',
      'log_a b = c means a^c = b',
      '√(ab) = √a × √b',
    ],
    workedExample: {
      title: 'Solve a logarithmic equation',
      question: 'Solve log_2 x = 5.',
      steps: [
        'Use the definition of logarithm: log_a b = c means a^c = b.',
        'So log_2 x = 5 means 2^5 = x.',
        '2^5 = 32',
      ],
      finalAnswer: 'x = 32',
    },
    commonMistake: {
      mistake: 'Treating log(a + b) as log a + log b.',
      correction: 'Logarithm rules apply to products, quotients, and powers, not sums inside the same log.',
    },
    practice: [
      'Simplify 2^3 × 2^5.',
      'Simplify √18.',
      'Solve log_3 x = 4.',
    ],
  },
  linearLaw: {
    title: 'Linear Law',
    form: 'Form 4',
    chapter: 'Chapter 6',
    subject: 'Additional Mathematics',
    learningOutcome: 'Transform non-linear relationships into a linear form and use a straight-line graph to find unknown constants.',
    concept: [
      'Linear law changes a relationship into the form Y = mX + c so that it can be represented by a straight-line graph.',
      'Choose X and Y carefully from the variables given. The gradient gives m and the vertical intercept gives c.',
      'Use the graph or transformed values to determine constants, then state the relationship in its original form.',
    ],
    formulas: [
      'Straight-line form: Y = mX + c',
      'Gradient: m = (Y₂ - Y₁) / (X₂ - X₁)',
      'For y = axⁿ, use Y = y and X = xⁿ',
      'Gradient = m and vertical intercept = c',
    ],
    workedExample: {
      title: 'Find constants from a linear relationship',
      question: 'Given y = ax² + b, the transformed equation is Y = 3X + 2 where Y = y and X = x². Find a and b.',
      steps: [
        'Compare Y = 3X + 2 with the linear form Y = mX + c.',
        'The gradient m is 3, so a = 3 because Y = ax² + b.',
        'The vertical intercept c is 2, so b = 2.',
        'Therefore the original relationship is y = 3x² + 2.',
      ],
      finalAnswer: 'a = 3 and b = 2',
    },
    commonMistake: {
      mistake: 'Reading the gradient and intercept from the original variables instead of the transformed X and Y values.',
      correction: 'Write the transformation first, then compare the result directly with Y = mX + c.',
    },
    practice: [
      'For y = ax² + b, a graph of y against x² has gradient 4 and intercept -1. Find a and b.',
      'For y = a/x + b, identify suitable X and Y values for a straight-line graph.',
      'Find the gradient through the transformed points (2, 7) and (5, 16).',
    ],
  },
  indexNumbers: {
    title: 'Index Numbers',
    form: 'Form 4',
    chapter: 'Chapter 10',
    subject: 'Additional Mathematics',
    learningOutcome: 'Calculate and interpret index numbers to compare changes in prices or quantities over time.',
    concept: [
      'An index number compares a value in a given year with its value in a chosen base year.',
      'The base year is assigned an index of 100. An index above 100 shows an increase, while an index below 100 shows a decrease.',
      'Use the context and units in the question when interpreting the percentage change.',
    ],
    formulas: [
      'Index number = (value in given year / value in base year) × 100',
      'Percentage change = index number - 100%',
      'Value in given year = (index number / 100) × value in base year',
      'Composite index: I = (ΣwI) / Σw',
    ],
    workedExample: {
      title: 'Calculate an index number and interpret it',
      question: 'The price of a textbook was RM40 in 2020 and RM50 in 2024. Taking 2020 as the base year, find the index number for 2024.',
      steps: [
        'Use index number = (given year value / base year value) × 100.',
        'Index number = (50 / 40) × 100.',
        'Index number = 125.',
        'The price increased by 25% from the base year.',
      ],
      finalAnswer: 'The index number is 125 and the increase is 25%.',
    },
    commonMistake: {
      mistake: 'Using the given year value as the denominator.',
      correction: 'The base year value is always the denominator and has index 100.',
    },
    practice: [
      'A meal costs RM8 in the base year and RM10 in the given year. Find its index number.',
      'An item has index number 115. State the percentage increase from the base year.',
      'An item costs RM72 when its index number is 120. Find its base year price.',
    ],
  },
  progressions: {
    title: 'Progressions',
    form: 'Form 4',
    chapter: 'Chapter 5',
    subject: 'Additional Mathematics',
    learningOutcome: 'Identify arithmetic and geometric progression patterns and calculate terms and sums.',
    concept: [
      'An arithmetic progression has a constant difference between consecutive terms.',
      'A geometric progression has a constant ratio between consecutive terms.',
      'The pattern helps us find a term or sum without listing every value one by one.',
    ],
    formulas: [
      'Arithmetic term: T_n = a + (n - 1)d',
      'Arithmetic sum: S_n = n/2 [2a + (n - 1)d]',
      'Geometric term: T_n = ar^(n-1)',
      'Geometric sum: S_n = a(r^n - 1) / (r - 1)',
    ],
    workedExample: {
      title: 'Find a term in an arithmetic progression',
      question: 'The first term of an arithmetic progression is 3 and the common difference is 5. Find the 6th term.',
      steps: [
        'Use T_n = a + (n - 1)d',
        'T_6 = 3 + (6 - 1)(5)',
        'T_6 = 3 + 25',
        'T_6 = 28',
      ],
      finalAnswer: 'The 6th term is 28',
    },
    commonMistake: {
      mistake: 'Using the common difference incorrectly when n is large.',
      correction: 'Always multiply the difference by (n - 1), not by n.',
    },
    practice: [
      'Find the 8th term of the sequence 4, 9, 14, 19, ...',
      'Find the sum of the first 5 terms of 2, 6, 10, ...',
      'Find the 5th term of the geometric sequence 3, 6, 12, ...',
    ],
  },
  coordinate: {
    title: 'Coordinate Geometry',
    form: 'Form 4',
    chapter: 'Chapter 7',
    subject: 'Additional Mathematics',
    learningOutcome: 'Use coordinate geometry to find gradients, equations of lines, and distances between points.',
    concept: [
      'Coordinate geometry connects algebra and graphing by using x and y values on a plane.',
      'The gradient tells us the steepness of a line and is calculated from two points.',
      'The equation of a straight line is often written as y = mx + c.',
    ],
    formulas: [
      'Gradient: m = (y₂ - y₁)/(x₂ - x₁)',
      'Distance: d = √((x₂ - x₁)² + (y₂ - y₁)²)',
      'Line equation: y = mx + c',
    ],
    workedExample: {
      title: 'Find the gradient of a line',
      question: 'Find the gradient of the line through A(2, 3) and B(6, 11).',
      steps: [
        'Use m = (y₂ - y₁)/(x₂ - x₁)',
        'm = (11 - 3)/(6 - 2)',
        'm = 8/4',
        'm = 2',
      ],
      finalAnswer: 'The gradient is 2',
    },
    commonMistake: {
      mistake: 'Swapping x and y values in the gradient formula.',
      correction: 'Subtract y-values in the numerator and x-values in the denominator in the same order.',
    },
    practice: [
      'Find the gradient of the line passing through (1, 2) and (5, 10).',
      'Find the distance between (0, 0) and (3, 4).',
      'Write the equation of a line with gradient 3 passing through (1, 2).',
    ],
  },
  vectors: {
    title: 'Vectors',
    form: 'Form 4',
    chapter: 'Chapter 8',
    subject: 'Additional Mathematics',
    learningOutcome: 'Work with vectors in component form, addition, and scalar multiples.',
    concept: [
      'A vector has both magnitude and direction.',
      'Vectors can be added by combining their horizontal and vertical components.',
      'A scalar multiple changes the magnitude of a vector without changing its direction, unless the scalar is negative.',
    ],
    formulas: [
      'Vector addition: a + b = (x₁ + x₂, y₁ + y₂)',
      'Scalar multiplication: k(a, b) = (ka, kb)',
      'Magnitude: |a| = √(x² + y²)',
    ],
    workedExample: {
      title: 'Add two vectors',
      question: 'Given a = (2, 3) and b = (4, 1), find a + b.',
      steps: [
        'Add the x-components: 2 + 4 = 6',
        'Add the y-components: 3 + 1 = 4',
        'So a + b = (6, 4)',
      ],
      finalAnswer: 'a + b = (6, 4)',
    },
    commonMistake: {
      mistake: 'Adding vector components in the wrong order or mixing x and y values.',
      correction: 'Add x with x and y with y separately.',
    },
    practice: [
      'Find a + b if a = (3, 5) and b = (1, 2).',
      'Find 3a if a = (2, -1).',
      'Find the magnitude of vector (3, 4).',
    ],
  },
  triangles: {
    title: 'Solution of Triangles',
    form: 'Form 4',
    chapter: 'Chapter 9',
    subject: 'Additional Mathematics',
    learningOutcome: 'Use trigonometric rules to find sides and angles in non-right triangles.',
    concept: [
      'The sine rule and cosine rule help solve triangles when the information is not limited to a right triangle.',
      'The choice of rule depends on which sides and angles are given.',
      'Draw the triangle carefully and label sides and angles before choosing a formula.',
    ],
    formulas: [
      'Sine rule: a / sin A = b / sin B = c / sin C',
      'Cosine rule: a² = b² + c² - 2bc cos A',
      'Area of triangle: Area = 1/2 ab sin C',
    ],
    workedExample: {
      title: 'Use the cosine rule',
      question: 'In triangle ABC, AB = 7 cm, AC = 5 cm, and angle A = 60°. Find BC.',
      steps: [
        'Use the cosine rule: BC² = AB² + AC² - 2(AB)(AC) cos 60°',
        'BC² = 7² + 5² - 2(7)(5)(0.5)',
        'BC² = 49 + 25 - 35 = 39',
        'BC = √39',
      ],
      finalAnswer: 'BC = √39 cm',
    },
    commonMistake: {
      mistake: 'Using the wrong side-angle pair in the sine rule.',
      correction: 'Match each side with the angle opposite it before using the ratio.',
    },
    practice: [
      'Use the sine rule to find side x in triangle ABC if A = 35°, B = 60°, and b = 8 cm.',
      'Find the area of a triangle with sides 6 cm and 8 cm and included angle 30°.',
      'Use the cosine rule to find the side opposite 70° in a triangle with two sides of length 9 cm and 11 cm.',
    ],
  },
  circularMeasure: {
    title: 'Circular Measure', form: 'Form 5', chapter: 'Chapter 1', subject: 'Additional Mathematics',
    learningOutcome: 'Use radians to calculate arc lengths, sector areas, and angles in circular problems.',
    concept: [
      'A radian is the angle at the centre subtended by an arc whose length equals the radius.',
      'Use radians in the arc-length and sector-area formulas. Convert degrees when the question gives a degree measure.',
      'A sector is a part of a circle bounded by two radii and an arc.',
    ],
    formulas: ['π radians = 180°', 'Arc length: s = rθ', 'Sector area: A = 1/2 r²θ'],
    workedExample: {
      title: 'Find an arc length', question: 'Find the arc length of a circle with radius 6 cm and angle 1.5 radians.',
      steps: ['Use s = rθ.', 'Substitute r = 6 and θ = 1.5.', 's = 6(1.5) = 9.'], finalAnswer: 'The arc length is 9 cm.',
    },
    commonMistake: { mistake: 'Using a degree angle directly in s = rθ.', correction: 'Convert the angle to radians before using the formula.' },
    practice: ['Find the arc length when r = 8 cm and θ = 0.75 radians.', 'Find the area of a sector with r = 5 cm and θ = 2 radians.'],
  },
  differentiation: {
    title: 'Differentiation', form: 'Form 5', chapter: 'Chapter 2', subject: 'Additional Mathematics',
    learningOutcome: 'Differentiate algebraic functions and use derivatives to find gradients, stationary points, and rates of change.',
    concept: [
      'Differentiation gives the gradient of a curve at a point and describes how quickly a quantity changes.',
      'Differentiate each term separately using the power rule, then substitute a value of x when required.',
      'A stationary point occurs where the gradient is zero. Use the second derivative to classify it when needed.',
    ],
    formulas: ['d/dx (xⁿ) = nxⁿ⁻¹', 'd/dx (constant) = 0', 'At a stationary point: dy/dx = 0'],
    workedExample: {
      title: 'Find stationary points', question: 'Given y = x³ - 3x² + 2, find the x-values of the stationary points.',
      steps: ['Differentiate: dy/dx = 3x² - 6x.', 'Set the gradient to zero: 3x² - 6x = 0.', 'Factorise: 3x(x - 2) = 0.', 'Therefore x = 0 or x = 2.'],
      finalAnswer: 'The stationary points occur at x = 0 and x = 2.',
    },
    commonMistake: { mistake: 'Forgetting to reduce the power after differentiating.', correction: 'Multiply by the original power, then subtract 1 from that power.' },
    practice: ['Differentiate y = 4x³ - 2x + 5.', 'Find the stationary points of y = x² - 6x + 4.', 'Find the gradient of y = 2x³ + x at x = 1.'],
  },
  integration: {
    title: 'Integration', form: 'Form 5', chapter: 'Chapter 3', subject: 'Additional Mathematics',
    learningOutcome: 'Integrate algebraic functions and use definite integrals to find areas under curves.',
    concept: [
      'Integration is the reverse process of differentiation. Integrate each term and increase its power by one.',
      'An indefinite integral represents a family of curves, so include the constant of integration C.',
      'A definite integral gives a signed area between two x-values. Split the region if a curve crosses the axis.',
    ],
    formulas: ['∫xⁿ dx = xⁿ⁺¹ / (n + 1) + C', '∫k dx = kx + C', 'Area = ∫ₐᵇ f(x) dx'],
    workedExample: {
      title: 'Integrate a polynomial', question: 'Find ∫(6x + 4) dx.',
      steps: ['Integrate 6x: 3x².', 'Integrate 4: 4x.', 'Add the constant of integration C.'], finalAnswer: '∫(6x + 4) dx = 3x² + 4x + C.',
    },
    commonMistake: { mistake: 'Leaving out + C in an indefinite integral.', correction: 'Add C unless the question gives limits and asks for a definite integral.' },
    practice: ['Find ∫(8x³ - 2x) dx.', 'Find the area under y = 2x from x = 0 to x = 3.', 'Differentiate your answer to check an indefinite integral.'],
  },
  permutationCombination: {
    title: 'Permutation and Combination', form: 'Form 5', chapter: 'Chapter 4', subject: 'Additional Mathematics',
    learningOutcome: 'Count arrangements and selections by deciding whether order matters.',
    concept: [
      'A permutation counts arrangements where changing the order creates a different outcome.',
      'A combination counts selections where order does not matter.',
      'Read the wording carefully before choosing the formula and check whether repetition is allowed.',
    ],
    formulas: ['nPr = n! / (n - r)!', 'nCr = n! / (r!(n - r)!)', 'n! = n(n - 1)(n - 2) ... 1'],
    workedExample: {
      title: 'Choose a combination', question: 'A class has 8 students. How many ways can 3 students be selected for a committee?',
      steps: ['Order does not matter, so use combinations.', 'Number of selections = 8C3.', '8C3 = 8! / (3!5!) = 56.'], finalAnswer: 'There are 56 possible committees.',
    },
    commonMistake: { mistake: 'Using permutation when the question only asks for a group.', correction: 'Use combination when rearranging the selected people does not create a new outcome.' },
    practice: ['How many ways can 2 books be selected from 7?', 'How many ways can 4 students be arranged in a row?', 'Evaluate 10C2.'],
  },
  probabilityDistribution: {
    title: 'Probability Distribution', form: 'Form 5', chapter: 'Chapter 5', subject: 'Additional Mathematics',
    learningOutcome: 'Represent discrete random variables in tables and calculate probabilities, expectation, and variance.',
    concept: [
      'A random variable assigns a numerical value to each outcome of a random experiment.',
      'For a discrete probability distribution, every probability is between 0 and 1 and all probabilities add to 1.',
      'The expectation is the long-run mean value of the random variable.',
    ],
    formulas: ['ΣP(X = x) = 1', 'E(X) = ΣxP(X = x)', 'Var(X) = E(X²) - [E(X)]²'],
    workedExample: {
      title: 'Find an unknown probability', question: 'A random variable X has P(X = 1) = 0.2, P(X = 2) = 0.5, and P(X = 3) = k. Find k.',
      steps: ['The probabilities must add to 1.', '0.2 + 0.5 + k = 1.', 'k = 1 - 0.7 = 0.3.'], finalAnswer: 'P(X = 3) = 0.3.',
    },
    commonMistake: { mistake: 'Forgetting that the probabilities must total 1.', correction: 'Add every probability and set the total equal to 1 before solving for an unknown.' },
    practice: ['Find k if the probabilities are 0.15, 0.25, and k.', 'Find E(X) for X = 1, 2 with probabilities 0.4, 0.6.', 'Check whether a proposed table is a valid probability distribution.'],
  },
  trigonometricFunctions: {
    title: 'Trigonometric Functions', form: 'Form 5', chapter: 'Chapter 6', subject: 'Additional Mathematics',
    learningOutcome: 'Use trigonometric identities and solve trigonometric equations in a stated range.',
    concept: [
      'Trigonometric functions describe relationships between angles and can be represented by graphs.',
      'Use identities to simplify expressions or change an equation into a form that can be solved.',
      'State the required interval and include every solution in that interval.',
    ],
    formulas: ['sin²x + cos²x = 1', 'tan x = sin x / cos x', '1 + tan²x = sec²x'],
    workedExample: {
      title: 'Solve a trigonometric equation', question: 'Solve sin x = 1/2 for 0° ≤ x ≤ 360°.',
      steps: ['The reference angle is 30° because sin 30° = 1/2.', 'Sine is positive in Quadrants I and II.', 'Therefore x = 30° or x = 150°.'], finalAnswer: 'x = 30° or x = 150°.',
    },
    commonMistake: { mistake: 'Giving only the calculator’s principal angle.', correction: 'Use the sign of the function and the stated range to find all solutions.' },
    practice: ['Solve cos x = 1/2 for 0° ≤ x ≤ 360°.', 'Simplify sin²x + cos²x.', 'Solve tan x = 1 for 0° ≤ x ≤ 360°.'],
  },
  linearProgramming: {
    title: 'Linear Programming', form: 'Form 5', chapter: 'Chapter 7', subject: 'Additional Mathematics',
    learningOutcome: 'Represent constraints as inequalities and find the maximum or minimum value of an objective function.',
    concept: [
      'Linear programming models a situation using variables, constraints, and an objective function.',
      'Each inequality gives a half-plane. The feasible region is the overlap that satisfies every constraint.',
      'The maximum or minimum value occurs at a vertex of the feasible region.',
    ],
    formulas: ['x ≥ 0, y ≥ 0', 'Constraint: ax + by ≤ c', 'Objective function: P = px + qy'],
    workedExample: {
      title: 'Evaluate an objective function', question: 'The feasible region has vertices (0, 0), (4, 0), and (2, 3). Find the maximum of P = 3x + 2y.',
      steps: ['At (0, 0), P = 0.', 'At (4, 0), P = 3(4) + 2(0) = 12.', 'At (2, 3), P = 3(2) + 2(3) = 12.', 'Compare the values at all vertices.'], finalAnswer: 'The maximum value is 12.',
    },
    commonMistake: { mistake: 'Testing a point outside the feasible region.', correction: 'Check every vertex satisfies all the original inequalities before using it.' },
    practice: ['Sketch the feasible region for x ≥ 0, y ≥ 0, and x + y ≤ 6.', 'Evaluate P = 2x + 5y at the vertices of a given region.', 'Identify the constraint represented by a boundary line.'],
  },
  kinematics: {
    title: 'Kinematics of Linear Motion', form: 'Form 5', chapter: 'Chapter 8', subject: 'Additional Mathematics',
    learningOutcome: 'Use displacement, velocity, acceleration, and calculus to describe motion in a straight line.',
    concept: [
      'Displacement s describes position relative to a fixed origin, while velocity v describes the rate of change of displacement.',
      'Acceleration describes the rate of change of velocity. Use signs consistently to show direction.',
      'Differentiate displacement to find velocity and integrate velocity to find displacement.',
    ],
    formulas: ['v = ds/dt', 'a = dv/dt', 's = ∫v dt'],
    workedExample: {
      title: 'Find velocity and acceleration', question: 'A particle has displacement s = t³ - 3t² + 2t metres. Find v and a when t = 2 seconds.',
      steps: ['Differentiate s: v = ds/dt = 3t² - 6t.', 'Differentiate v: a = dv/dt = 6t - 6.', 'At t = 2, v = 12 - 12 = 0.', 'At t = 2, a = 12 - 6 = 6.'], finalAnswer: 'Velocity is 0 m/s and acceleration is 6 m/s².',
    },
    commonMistake: { mistake: 'Confusing displacement with distance travelled.', correction: 'Use displacement with its sign for position; consider direction changes when finding total distance.' },
    practice: ['Find v when s = 2t² + 5t.', 'Find a when v = 4t³ - t.', 'Find the displacement change by integrating v = 3t² from t = 0 to t = 2.'],
  },
};

const LINEAR_EQUATIONS_LESSON = {
  headerTitle: 'Linear Equations',
  headerSubtitle: 'Solve equations involving one variable',
  conceptSummary: 'A linear equation has a variable with highest power 1. Keep both sides balanced while isolating the variable.',
  keyIdeas: [
    'Apply the same operation to both sides of the equation.',
    'Undo addition or subtraction before undoing multiplication or division.',
  ],
  workedExample: {
    problem: '2x + 3 = 7',
    steps: [
      { title: 'Step 1. Subtract 3 from both sides', equation: '2x + 3 - 3 = 7 - 3', result: '2x = 4', explanation: 'Remove the constant term.' },
      { title: 'Step 2. Divide both sides by 2', equation: '2x / 2 = 4 / 2', result: 'x = 2', explanation: 'Undo the coefficient to isolate x.' },
    ],
  },
};

function resolveStructuredLesson(topicContent, fallbackTopicName) {
  const source = `${topicContent?.topic_name || ''} ${topicContent?.topic_code || ''} ${fallbackTopicName || ''}`.toLowerCase();

  if (source.includes('function') && !source.includes('quadratic') && !source.includes('trigonometric')) {
    return KSSM_LEARNING_LIBRARY.functions;
  }
  if (source.includes('quadratic')) {
    return KSSM_LEARNING_LIBRARY.quadratic;
  }
  if (source.includes('system') && source.includes('equation')) {
    return KSSM_LEARNING_LIBRARY.systems;
  }
  if (source.includes('index number')) {
    return KSSM_LEARNING_LIBRARY.indexNumbers;
  }
  if (source.includes('index') || source.includes('logarithm') || source.includes('surd')) {
    return KSSM_LEARNING_LIBRARY.indices;
  }
  if (source.includes('progression')) {
    return KSSM_LEARNING_LIBRARY.progressions;
  }
  if (source.includes('linear law')) {
    return KSSM_LEARNING_LIBRARY.linearLaw;
  }
  if (source.includes('circular measure')) {
    return KSSM_LEARNING_LIBRARY.circularMeasure;
  }
  if (source.includes('differentiation')) {
    return KSSM_LEARNING_LIBRARY.differentiation;
  }
  if (source.includes('integration')) {
    return KSSM_LEARNING_LIBRARY.integration;
  }
  if (source.includes('permutation') || source.includes('combination')) {
    return KSSM_LEARNING_LIBRARY.permutationCombination;
  }
  if (source.includes('probability distribution')) {
    return KSSM_LEARNING_LIBRARY.probabilityDistribution;
  }
  if (source.includes('trigonometric')) {
    return KSSM_LEARNING_LIBRARY.trigonometricFunctions;
  }
  if (source.includes('linear programming')) {
    return KSSM_LEARNING_LIBRARY.linearProgramming;
  }
  if (source.includes('kinematics')) {
    return KSSM_LEARNING_LIBRARY.kinematics;
  }
  if (source.includes('coordinate')) {
    return KSSM_LEARNING_LIBRARY.coordinate;
  }
  if (source.includes('vector')) {
    return KSSM_LEARNING_LIBRARY.vectors;
  }
  if (source.includes('triangle')) {
    return KSSM_LEARNING_LIBRARY.triangles;
  }

  return {
    title: topicContent?.topic_name || fallbackTopicName || 'Topic',
    form: `Form ${topicContent?.form_level || 4}`,
    chapter: `Chapter ${topicContent?.chapter_number || 1}`,
    subject: 'Additional Mathematics',
    learningOutcome: 'Understand the key concepts and apply them correctly in SPM-style questions.',
    concept: [
      topicContent?.concept_explanation || 'This topic builds the key mathematical skills needed for solving SPM-based questions.',
    ],
    formulas: Array.isArray(topicContent?.key_formulas) && topicContent.key_formulas.length ? topicContent.key_formulas : ['Use the topic rule or formula when the question matches the pattern.'],
    workedExample: {
      title: topicContent?.worked_example_title || 'Worked example',
      question: topicContent?.worked_example_problem || 'Apply the correct method to solve the question.',
      steps: Array.isArray(topicContent?.worked_example_steps) && topicContent.worked_example_steps.length
        ? topicContent.worked_example_steps
        : ['Identify the known values.', 'Choose the formula or method.', 'Substitute carefully and simplify.'],
      finalAnswer: 'Simplify your final answer clearly and check the units or conditions.',
    },
    commonMistake: {
      mistake: 'Skipping the method check before solving.',
      correction: 'Identify the pattern, choose the correct rule, and then substitute carefully.',
    },
    practice: [
      'Try one similar question from this topic.',
      'Check the units, signs, and final answer carefully.',
    ],
  };
}

export default function StudentTopicDetailScreen({ route, navigation }) {
  const { topicId, topicName, progressPercent } = route.params || {};
  const { token, apiBaseUrl } = useContext(AuthContext);

  const [topicContent, setTopicContent] = useState(null);
  const [teacherResources, setTeacherResources] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const headers = useMemo(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  async function callApi(path, options = {}) {
    try {
      const response = await fetch(`${apiBaseUrl}${path}`, options);
      const text = await response.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { detail: text || `HTTP ${response.status}` };
      }
      return { ok: response.ok, status: response.status, data };
    } catch {
      return {
        ok: false,
        status: 0,
        data: { detail: 'Cannot connect to backend.' },
      };
    }
  }

  async function loadTopicLearningData({ silent = false } = {}) {
    if (!token || !topicId) return;
    if (!silent) setIsLoading(true);

    try {
      const [contentResult, resourcesResult] = await Promise.all([
        callApi(`/topics/${encodeURIComponent(String(topicId))}/content`, {
          method: 'GET',
          headers,
        }),
        callApi(`/students/resources?topic_id=${encodeURIComponent(String(topicId))}`, {
          method: 'GET',
          headers,
        }),
      ]);

      if (contentResult.ok && contentResult.data) {
        setTopicContent(contentResult.data);
      } else {
        setTopicContent(null);
        if (!silent) {
          Alert.alert('Topic content unavailable', String(contentResult?.data?.detail || 'Request failed'));
        }
      }

      if (resourcesResult.ok && Array.isArray(resourcesResult.data)) {
        setTeacherResources(resourcesResult.data);
      } else {
        setTeacherResources([]);
      }
    } finally {
      if (!silent) setIsLoading(false);
    }
  }

  useFocusEffect(
    React.useCallback(() => {
      loadTopicLearningData();
    }, [token, topicId, apiBaseUrl, headers])
  );

  const structuredLesson = useMemo(
    () => resolveStructuredLesson(topicContent, topicName),
    [topicContent, topicName]
  );

  async function handleRefresh() {
    setIsRefreshing(true);
    try {
      await loadTopicLearningData({ silent: true });
    } finally {
      setIsRefreshing(false);
    }
  }

  function handleStartPractice() {
    if (!topicId) return;
    const label = topicContent?.topic_name || topicName || 'Topic Practice';
    navigation.navigate('StudentPracticeSession', {
      mode: 'topic',
      topicId,
      topicName: label,
      title: `Practice ${label}`,
    });
  }

  function handleAskVqa() {
    const label = isLinearEquationsTopic(topicContent, topicName)
      ? 'Linear Equations'
      : (structuredLesson?.title || topicContent?.topic_name || topicName || 'this topic');
    navigation.navigate('MainTabs', {
      screen: 'VQA Tutor',
      params: {
        selectedTopic: label,
        selectedForm: structuredLesson?.form || `Form ${topicContent?.form_level || 5}`,
        selectedChapter: structuredLesson?.chapter || `Chapter ${topicContent?.chapter_number || 1}`,
        prefillQuestion: `I am studying ${label}. Explain the concept and solve one similar example step by step.`,
      },
    });
  }

  async function handleOpenTeacherResource(resource) {
    const directUrl = normalizeUrl(resource?.url);
    const uploadedFileUrl = resolveBackendResourceUrl(resource?.file_path, apiBaseUrl);
    const target = directUrl || uploadedFileUrl;

    if (!target) {
      Alert.alert('No file or link', 'This resource has no openable link yet.');
      return;
    }

    const canOpen = await Linking.canOpenURL(target);
    if (!canOpen) {
      Alert.alert('Cannot open', 'Your device cannot open this resource link.');
      return;
    }

    await Linking.openURL(target);
  }

  if (!topicId) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
        <View style={styles.centered}>
          <StateIllustration iconKey="resource" title="Topic details are unavailable for this card." />
        </View>
      </SafeAreaView>
    );
  }

  if (isLoading && !topicContent) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
        <View style={styles.centered}>
          <ActivityIndicator color={color.black} />
          <Text style={styles.loadingText}>Loading topic content...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!topicContent) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
        <View style={styles.centered}>
          <StateIllustration iconKey="resource" title="No seeded content available for this topic yet." />
          <TouchableOpacity style={styles.primaryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.primaryButtonText}>Back to Learn</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const linearLessonActive = isLinearEquationsTopic(topicContent, topicName);
  const topicCategory = getTopicCategoryFromTopic({
    topic_name: topicContent?.topic_name || topicName,
    topic_code: topicContent?.topic_code,
  });
  const TopicIcon = getTopicIconComponent(topicCategory);
  const progressValue = Number(progressPercent);
  const hasProgress = Number.isFinite(progressValue);

  const linearLessonResources = teacherResources.map((resource) => ({
      key: `teacher-${resource.id}`,
      source: 'Teacher',
      title: String(resource?.title || 'Teacher Resource'),
      description: String(resource?.description || '').trim(),
      classroomName: resource?.classroom_name ? `Classroom: ${resource.classroom_name}` : 'All classrooms',
      uploadedDate: resource?.created_at ? `Uploaded: ${new Date(resource.created_at).toLocaleDateString()}` : null,
      canOpen: Boolean(resource?.url || resource?.file_path),
      onOpen: () => handleOpenTeacherResource(resource),
  }));

  if (linearLessonActive) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={color.black} />}
        >
          <View style={styles.heroCard}>
            <View style={styles.heroTitleRow}>
              <View style={styles.heroIconWrap}>
                <TopicIcon size={18} color={color.black} />
              </View>
              <Text style={styles.heroTitle}>{LINEAR_EQUATIONS_LESSON.headerTitle}</Text>
            </View>
            <Text style={styles.heroSubtitle}>{LINEAR_EQUATIONS_LESSON.headerSubtitle}</Text>
            {hasProgress ? (
              <View style={styles.progressPill}>
                <Text style={styles.progressPillText}>{Math.max(0, Math.min(100, Math.round(progressValue)))}% progress</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <BookOpen size={17} color={color.black} />
              <Text style={styles.sectionTitle}>Concept Summary</Text>
            </View>
            <MathText value={LINEAR_EQUATIONS_LESSON.conceptSummary} style={styles.sectionBody} />
          </View>

          <View style={styles.keyIdeaCard}>
            <Text style={styles.keyIdeaTitle}>Key Idea</Text>
            {LINEAR_EQUATIONS_LESSON.keyIdeas.map((idea, index) => (
              <View key={`linear-key-idea-${index}`} style={styles.keyIdeaRow}>
                <View style={styles.keyIdeaDot} />
                <MathText value={idea} style={styles.keyIdeaText} />
              </View>
            ))}
          </View>

          <View style={styles.exampleHighlightCard}>
            <View style={styles.sectionTitleRow}>
              <ClipboardList size={17} color={color.black} />
              <Text style={styles.sectionTitle}>Worked Example</Text>
            </View>

            <Text style={styles.exampleLead}>Solve:</Text>
            <MathText value={LINEAR_EQUATIONS_LESSON.workedExample.problem} style={styles.exampleEquation} />

            <View style={styles.stepWrap}>
              {LINEAR_EQUATIONS_LESSON.workedExample.steps.map((step, index) => (
                <View key={`linear-step-${index}`} style={styles.stepCard}>
                  <Text style={styles.stepTitle}>{step.title}</Text>
                  <MathText value={step.equation} style={styles.stepEquation} />
                  <MathText value={step.result} style={styles.stepResult} />
                  <Text style={styles.stepExplanation}>{step.explanation}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <CheckCircle size={17} color={color.black} />
              <Text style={styles.sectionTitle}>Class Resources</Text>
            </View>
            <Text style={styles.helperText}>Resources shared by your teacher for this topic.</Text>
            <Text style={styles.resourceSubTitle}>Teacher Uploads</Text>

            {linearLessonResources.length === 0 ? (
              <View style={styles.emptyResourceCard}>
                <StateIllustration
                  iconKey="resource"
                  title="No resources available yet"
                  description="No teacher resources linked to this topic yet."
                />
              </View>
            ) : (
              linearLessonResources.map((resource) => (
                <View key={resource.key} style={styles.resourceCard}>
                  <Text style={styles.resourceTitle}>{resource.title}</Text>
                  {resource.description ? <Text style={styles.resourceDesc}>{resource.description}</Text> : null}
                  <Text style={styles.resourceMeta}>{resource.classroomName}</Text>
                  {resource.uploadedDate ? <Text style={styles.resourceMeta}>{resource.uploadedDate}</Text> : null}
                  {resource.canOpen && resource.onOpen ? (
                    <TouchableOpacity style={styles.linkButton} onPress={resource.onOpen}>
                      <Text style={styles.linkButtonText}>Open Resource</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))
            )}
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionTitleRow}>
              <Sparkles size={17} color={color.black} />
              <Text style={styles.sectionTitle}>Action</Text>
            </View>
            <Text style={styles.helperText}>Apply the method immediately, then ask VQA for another guided equation.</Text>
            <View style={styles.ctaRow}>
              <TouchableOpacity style={styles.ghostButton} onPress={handleStartPractice}>
                <PlayCircle size={16} color={color.text} />
                <Text style={styles.ghostButtonText}>Start Practice</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.primaryButton} onPress={handleAskVqa}>
                <Sparkles size={16} color={color.white} />
                <Text style={styles.primaryButtonText}>Ask VQA</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={color.black} />}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroTitleRow}>
            <View style={styles.heroIconWrap}>
              <TopicIcon size={18} color={color.black} />
            </View>
            <Text style={styles.heroTitle}>{structuredLesson.title}</Text>
          </View>
          <Text style={styles.heroSubtitle}>
            {structuredLesson.form} • {structuredLesson.chapter} • {structuredLesson.subject}
          </Text>
          <Text style={styles.heroBody}>{structuredLesson.learningOutcome}</Text>
          {hasProgress ? (
            <View style={styles.progressPill}>
              <Text style={styles.progressPillText}>{Math.max(0, Math.min(100, Math.round(progressValue)))}% progress</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <BookOpen size={17} color={color.black} />
            <Text style={styles.sectionTitle}>Concept Explanation</Text>
          </View>
          {(Array.isArray(structuredLesson.concept) ? structuredLesson.concept : [structuredLesson.concept]).map((item, index) => (
            <AIAnswerRenderer
              key={`lesson-concept-${index}`}
              value={String(item || '')}
              contentContainerStyle={{ marginTop: index === 0 ? 8 : 10 }}
            />
          ))}
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <Sparkles size={17} color={color.black} />
            <Text style={styles.sectionTitle}>Key Formula / Rule</Text>
          </View>

          {(structuredLesson.formulas || []).length > 0 ? (
            <View style={styles.formulaWrap}>
              {(structuredLesson.formulas || []).map((formula, index) => (
                <View key={`${topicContent.topic_id}-formula-${index}`} style={styles.formulaRow}>
                  <Text style={styles.formulaBullet}>•</Text>
                  <MathText value={formula} style={styles.formulaText} />
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.helperText}>Formula highlights will appear here as content is expanded.</Text>
          )}
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <ClipboardList size={17} color={color.black} />
            <Text style={styles.sectionTitle}>Worked Example</Text>
          </View>

          <Text style={styles.exampleTitle}>{structuredLesson.workedExample.title}</Text>
          <MathText value={structuredLesson.workedExample.question} style={styles.exampleProblem} />

          <View style={styles.stepWrap}>
            {(structuredLesson.workedExample.steps || []).map((step, index) => (
              <View key={`${topicContent.topic_id}-step-${index}`} style={styles.stepRow}>
                <View style={styles.stepIndexBubble}>
                  <Text style={styles.stepIndexText}>{index + 1}</Text>
                </View>
                <MathText value={step} style={styles.stepText} />
              </View>
            ))}
          </View>

          <Text style={styles.stepResult}>{structuredLesson.workedExample.finalAnswer}</Text>

          <View style={styles.ctaRow}>
            <TouchableOpacity style={styles.ghostButton} onPress={handleStartPractice}>
              <PlayCircle size={16} color={color.text} />
              <Text style={styles.ghostButtonText}>Start Practice</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryButton} onPress={handleAskVqa}>
              <Sparkles size={16} color={color.white} />
              <Text style={styles.primaryButtonText}>Ask AI Tutor</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <CheckCircle size={17} color={color.black} />
            <Text style={styles.sectionTitle}>Common Mistake</Text>
          </View>
          <Text style={styles.exampleLead}>Common mistake</Text>
          <MathText value={structuredLesson.commonMistake.mistake} style={styles.sectionBody} />
          <Text style={styles.exampleLead}>Correction</Text>
          <MathText value={structuredLesson.commonMistake.correction} style={styles.sectionBody} />
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <PlayCircle size={17} color={color.black} />
            <Text style={styles.sectionTitle}>Try It Yourself</Text>
          </View>
          {(structuredLesson.practice || []).map((item, index) => (
            <View key={`practice-${index}`} style={styles.keyIdeaRow}>
              <View style={styles.keyIdeaDot} />
              <MathText value={item} style={styles.keyIdeaText} />
            </View>
          ))}
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionTitleRow}>
            <CheckCircle size={17} color={color.black} />
            <Text style={styles.sectionTitle}>Class Resources</Text>
          </View>
          <Text style={styles.helperText}>Resources shared by your teacher for this topic.</Text>

          <Text style={styles.resourceSubTitle}>Teacher Uploads</Text>
          {teacherResources.length === 0 ? (
            <StateIllustration iconKey="resource" title="No teacher resources linked to this topic yet." compact />
          ) : (
            teacherResources.map((resource) => (
              <View key={`teacher-resource-${resource.id}`} style={styles.resourceCard}>
                <Text style={styles.resourceTitle}>{resource.title}</Text>
                {resource.description ? <Text style={styles.resourceDesc}>{resource.description}</Text> : null}
                <Text style={styles.resourceMeta}>
                  {resource.classroom_name ? `Classroom: ${resource.classroom_name}` : 'All classrooms'}
                </Text>
                {resource.created_at ? (
                  <Text style={styles.resourceMeta}>
                    Uploaded: {new Date(resource.created_at).toLocaleDateString()}
                  </Text>
                ) : null}
                <TouchableOpacity style={styles.linkButton} onPress={() => handleOpenTeacherResource(resource)}>
                  <Text style={styles.linkButtonText}>Open Resource</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: color.bg },
  container: { flex: 1, backgroundColor: color.bg },
  content: { padding: 16, paddingBottom: 28 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  loadingText: { marginTop: 8, color: color.textSecondary },
  notice: { color: color.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 10 },

  heroCard: {
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.panel,
    backgroundColor: color.surface,
    padding: 14,
    ...shadowWhisper,
  },
  heroTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: color.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  heroTitle: { color: color.headline, fontSize: 24, fontWeight: '800' },
  heroSubtitle: { marginTop: 4, color: color.textSecondary, fontWeight: '600' },
  heroBody: { marginTop: 8, color: color.textSecondary, lineHeight: 20 },
  progressPill: {
    marginTop: 10,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.pill,
    backgroundColor: color.surface,
    minHeight: 28,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  progressPillText: { color: color.textSecondary, fontSize: 12, fontWeight: '700' },

  sectionCard: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 12,
    ...shadowWhisper,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  sectionTitle: { color: color.headline, fontSize: 17, fontWeight: '800' },
  sectionBody: { marginTop: 8, color: color.text, lineHeight: 21, fontSize: 15 },
  keyIdeaCard: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: '#F8FAFC',
    padding: 12,
  },
  keyIdeaTitle: { color: color.headline, fontWeight: '800', fontSize: 16 },
  keyIdeaRow: { marginTop: 8, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  keyIdeaDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginTop: 7,
    backgroundColor: color.black,
  },
  keyIdeaText: { color: color.text, lineHeight: 20, flex: 1 },

  formulaWrap: { marginTop: 8, gap: 8 },
  formulaRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  formulaBullet: { color: color.textSecondary, marginTop: 1 },
  formulaText: { color: color.text, lineHeight: 21, flex: 1 },

  exampleTitle: { marginTop: 10, color: color.headline, fontWeight: '700', fontSize: 15 },
  exampleHighlightCard: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: color.border,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 12,
    ...shadowWhisper,
  },
  exampleLead: { marginTop: 8, color: color.textSecondary, fontSize: 12, fontWeight: '700' },
  exampleEquation: {
    marginTop: 6,
    color: color.headline,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  exampleProblem: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: '#F8FAFC',
    padding: 10,
    color: color.text,
    lineHeight: 21,
  },

  stepWrap: { marginTop: 10, gap: 8 },
  stepCard: {
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 10,
  },
  stepTitle: { color: color.headline, fontWeight: '700', fontSize: 14 },
  stepEquation: { marginTop: 6, color: color.text, lineHeight: 20 },
  stepResult: { marginTop: 4, color: color.headline, fontSize: 16, fontWeight: '800' },
  stepExplanation: { marginTop: 6, color: color.textSecondary, lineHeight: 18, fontSize: 13 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  stepIndexBubble: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: color.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  stepIndexText: { color: color.textSecondary, fontSize: 12, fontWeight: '700' },
  stepText: { color: color.text, lineHeight: 20, flex: 1, marginTop: 2 },

  ctaRow: { marginTop: 12, flexDirection: 'row', gap: 8 },
  ghostButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
    flexDirection: 'row',
    gap: 6,
  },
  ghostButtonText: { color: color.text, fontWeight: '700' },
  primaryButton: {
    minHeight: 44,
    borderRadius: radius.pill,
    backgroundColor: color.black,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
  },
  primaryButtonText: { color: color.white, fontWeight: '700' },

  resourceSubTitle: { marginTop: 10, color: color.textSecondary, fontSize: 12, fontWeight: '700' },
  emptyResourceCard: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    backgroundColor: color.surface,
    padding: 10,
  },
  emptyResourceTitle: { color: color.headline, fontSize: 14, fontWeight: '700' },
  resourceCard: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.card,
    padding: 10,
    backgroundColor: color.surface,
  },
  resourceHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  resourceTitle: { color: color.headline, fontWeight: '700' },
  sourcePill: {
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.pill,
    minHeight: 24,
    paddingHorizontal: 8,
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  sourcePillText: { color: color.textSecondary, fontSize: 11, fontWeight: '700' },
  resourceDesc: { marginTop: 4, color: color.textSecondary, lineHeight: 18 },
  resourceMeta: { marginTop: 4, color: color.textSecondary, fontSize: 12 },
  linkButton: {
    marginTop: 8,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderColor: color.inputBorder,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    minHeight: 32,
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  linkButtonText: { color: color.text, fontWeight: '700', fontSize: 12 },
  helperText: { marginTop: 8, color: color.textSecondary, lineHeight: 18 },
});
