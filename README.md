# E-Learning Platform Demo - React Native Explanation

This demo provides a modern UI for an E-learning application using React Native. It is designed to be run in an Expo environment and showcases authentication flow and a main dashboard with bottom navigation.

## 1. Project Structure
The code is consolidated into a single `App.js` for easy copy-pasting, but it is organized into logical sections:
- **Mock Data**: Simulated course data to populate the UI.
- **Components**: Reusable UI elements (like `CourseCard`).
- **Screens**: Individual pages (Login, Register, Home, My Courses, Profile).
- **Navigation**: Setup for Stack and Bottom Tab navigation.
- **Styles**: Modern CSS-in-JS definitions using `StyleSheet`.

## 2. Navigation Flow
We use `@react-navigation` to handle app flow:
- **Stack Navigator**: Manages the authentication flow (Login -> Register).
- **Bottom Tab Navigator**: Once logged in, the user enters the `MainTabs`, which provides access to Home, My Courses, and Profile.

## 3. Key Screens
### Authentication (Login/Register)
- Features a clean, minimalist design with large titles and rounded input fields.
- Uses `useState` to track input values.
- Navigation transitions simulate the login process.

### Home Screen
- Includes a welcome header with a profile avatar.
- **Search Bar**: A modern, shadowed search input.
- **Featured Courses**: A horizontal `ScrollView` displaying courses with images, ratings, and prices.
- **Categories**: A grid of selectable badges for different subjects.

### My Courses
- A placeholder "Empty State" screen demonstrating how content would look before a user enrolls.

### Profile
- Displays user information and a list of common settings/actions.
- Includes a "Logout" button that navigates back to the Login screen.

## 4. Dependencies Used
To run this demo, ensure you have these libraries installed in your React Native project:
- `@react-navigation/native`
- `@react-navigation/native-stack`
- `@react-navigation/bottom-tabs`
- `react-native-safe-area-context`
- `react-native-screens`
- `lucide-react-native` (for the modern icons)

## 5. UI/UX Principles Applied
- **Visual Hierarchy**: Clear use of bold typography for headings.
- **Modern Palette**: Uses Indigo (`#6366F1`) as the primary brand color against a light slate background (`#F8FAFC`).
- **Spacing**: Generous padding and margins to prevent clutter.
- **Feedback**: `TouchableOpacity` is used for all interactive elements to provide visual feedback.

## Demo seed data (FYP - SPM Additional Mathematics)
Use the backend seed script to generate syllabus-aligned demo data for teachers, students, classrooms, quizzes, community feed, and practice flows.

### 1) Create tables + topics (first time only)
```bash
python -m backend.scripts.init_db
```

### 2) Seed demo data
```bash
python -m backend.scripts.seed_demo
```

### Demo accounts (shared password)
Password for all demo accounts: `DemoPass123!`

**Teachers**
- tan.meiling@spm-demo.edu (Ms. Tan Mei Ling - Form 4)
- ahmad.hafiz@spm-demo.edu (Mr. Ahmad Hafiz - Form 5)

**Students**
- jason.ng@spm-demo.edu
- nur.aisyah@spm-demo.edu
- tan.weijun@spm-demo.edu
- siti.nurhaliza@spm-demo.edu
- lim.jiaen@spm-demo.edu
- muhammad.danish@spm-demo.edu
- chong.kaixin@spm-demo.edu
- arif.hakimi@spm-demo.edu
- priya.nair@spm-demo.edu
- lee.xinyi@spm-demo.edu
- amirul.syafiq@spm-demo.edu
- wong.zhihao@spm-demo.edu

### Classroom codes
- F4CORE (Form 4 Add Maths - Core Foundations)
- F4GEOM (Form 4 Add Maths - Geometry and Vectors)
- F5CALC (Form 5 Add Maths - Calculus and Circular Measure)
- F5PROB (Form 5 Add Maths - Probability and Trigonometry)

### Presentation flow supported
- Login as Ms. Tan Mei Ling, view Form 4 classrooms, and open quizzes/results.
- Login as Mr. Ahmad Hafiz, review Form 5 quizzes, and check submissions.
- Open the community feed to view syllabus-aligned posts with teacher-verified answers.
- Login as a student, view assigned quizzes, attempt a quiz, and review results.
- Open the VQA tutor page and test a sample image question.

### Warning
- This dataset contains fake demo data only. Do not use it in production.

### Notes
- The current schema does not store a separate explanation field for quiz questions. Teacher explanations are shown via verified community comments.
- VQA history is not stored in the database. The VQA screen uses the live `/solve-math/` endpoint and requires AI provider keys in [backend/.env](backend/.env).
