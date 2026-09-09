import React, { useContext, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BookOpen, Eye, EyeOff, GraduationCap, Home, Search, User, Users, LibraryBig, Sparkles } from 'lucide-react-native';
import { AuthProvider, AuthContext } from './auth/AuthContext';
import FeedScreen from './screens/FeedScreen';
import PostDetailScreen from './screens/PostDetailScreen';
import ClassroomScreen from './screens/ClassroomScreen';
import TeacherQuizScreen from './screens/TeacherQuizScreen';
import StudentPracticeScreen from './screens/StudentPracticeScreen';
import AdminTeacherScreen from './screens/AdminTeacherScreen';
import StudentDashboardScreen from './screens/StudentDashboardScreen';
import StudentLearnScreen from './screens/StudentLearnScreen';
import CreatePostScreen from './screens/CreatePostScreen';
import StudentProfileScreen from './screens/StudentProfileScreen';
import StudentEditProfileScreen from './screens/StudentEditProfileScreen';
import StudentChangePasswordScreen from './screens/StudentChangePasswordScreen';
import StudentMyClassesScreen from './screens/StudentMyClassesScreen';
import StudentHelpAboutScreen from './screens/StudentHelpAboutScreen';
import TeacherDashboardScreen from './screens/TeacherDashboardScreen';
import TeacherResourcesScreen from './screens/TeacherResourcesScreen';
import AdminDashboardScreen from './screens/AdminDashboardScreen';
import VQAScreen from './screens/VQAScreen';
import ClassroomTimelineScreen from './screens/ClassroomTimelineScreen';
import StudentQuizAttemptScreen from './screens/StudentQuizAttemptScreen';
import StudentQuizReviewScreen from './screens/StudentQuizReviewScreen';
import StudentPracticeSessionScreen from './screens/StudentPracticeSessionScreen';
import StudentTopicDetailScreen from './screens/StudentTopicDetailScreen';
import TeacherQuizListScreen from './screens/TeacherQuizListScreen';
import TeacherQuizDetailScreen from './screens/TeacherQuizDetailScreen';
import AdminClassroomManagementScreen from './screens/AdminClassroomManagementScreen';
import AdminModerationScreen from './screens/AdminModerationScreen';
import TeacherProfileScreen from './screens/TeacherProfileScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function RoleSelectScreen({ navigation }) {
  return (
    <SafeAreaView style={styles.roleSelectContainer}>
      <View style={styles.roleSelectInner}>
        <View style={styles.roleSelectHeader}>
          <Text style={styles.roleSelectTitle}>MathLearn</Text>
          <Text style={styles.roleSelectSubtitle}>Select your role to continue</Text>
        </View>

        <TouchableOpacity
          style={styles.roleOptionCard}
          onPress={() => navigation.navigate('Login', { selectedRole: 'student' })}
        >
          <View style={styles.roleOptionIconCircle}>
            <GraduationCap size={28} color="#4F46E5" />
          </View>
          <View style={styles.roleOptionContent}>
            <Text style={styles.roleOptionTitle}>Student</Text>
            <Text style={styles.roleOptionDescription}>Access lessons, quizzes, and AI tutor</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.roleOptionCard}
          onPress={() => navigation.navigate('Login', { selectedRole: 'teacher' })}
        >
          <View style={styles.roleOptionIconCircle}>
            <BookOpen size={28} color="#2563EB" />
          </View>
          <View style={styles.roleOptionContent}>
            <Text style={styles.roleOptionTitle}>Teacher</Text>
            <Text style={styles.roleOptionDescription}>Manage classrooms and create quizzes</Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.navigate('Login', { selectedRole: 'admin' })}>
          <Text style={styles.adminLoginLink}>Admin Login</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function LoginScreen({ navigation, route }) {
  const incomingRole = String(route?.params?.selectedRole || 'student').toLowerCase();
  const selectedRole = ['student', 'teacher', 'admin'].includes(incomingRole) ? incomingRole : 'student';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(selectedRole);
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login } = useContext(AuthContext);

  useEffect(() => {
    setRole(selectedRole);
  }, [selectedRole]);

  async function handleLogin() {
    if (!email.trim() || !password) {
      Alert.alert('Missing fields', 'Please enter email and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await login(email.trim(), password, role);
      if (!result.ok) {
        Alert.alert('Login failed', String(result?.data?.detail || 'Unable to login'));
        return;
      }

      navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
    } catch (error) {
      Alert.alert('Login error', String(error));
    } finally {
      setIsSubmitting(false);
    }
  }

  const switchRolePrompt =
    role === 'student'
      ? 'Not a student? Switch to Teacher'
      : role === 'teacher'
        ? 'Not a teacher? Switch to Student'
        : 'Not an admin? Switch to Student';

  return (
    <SafeAreaView style={styles.authContainer}>
      <ScrollView contentContainerStyle={[styles.authInner, styles.loginInner]} keyboardShouldPersistTaps="handled">
        <View style={styles.loginTopContent}>
          <View style={styles.authHeader}>
            <Text style={styles.authTitle}>Role Login</Text>
            <Text style={styles.authSubtitle}>Role-based learning platform access</Text>
          </View>

          <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="Email" autoCapitalize="none" />
          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity style={styles.eyeIcon} onPressIn={() => setShowPassword(true)} onPressOut={() => setShowPassword(false)}>
              {showPassword ? <Eye size={20} color="#64748B" /> : <EyeOff size={20} color="#64748B" />}
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.primaryButton} onPress={handleLogin} disabled={isSubmitting}>
            {isSubmitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.buttonText}>Login as {role}</Text>}
          </TouchableOpacity>

          {role === 'student' ? (
            <TouchableOpacity onPress={() => navigation.navigate('Register')}>
              <Text style={styles.secondaryButtonText}>Student Sign Up</Text>
            </TouchableOpacity>
          ) : role === 'teacher' ? (
            <TouchableOpacity onPress={() => navigation.navigate('Register', { selectedRole: 'teacher' })}>
              <Text style={styles.secondaryButtonText}>Teacher Sign Up</Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.authHintText}>Admin accounts can only be created by an administrator.</Text>
          )}
        </View>

        <View style={styles.loginBottomWrap}>
          <TouchableOpacity onPress={() => navigation.navigate('RoleSelect')}>
            <Text style={styles.switchRoleText}>{switchRolePrompt}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function RegisterScreen({ navigation, route }) {
  const requestedRole = String(route?.params?.selectedRole || 'student').toLowerCase();
  const registrationRole = requestedRole === 'teacher' ? 'teacher' : 'student';
  const isTeacherRegistration = registrationRole === 'teacher';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { registerStudent, registerTeacher } = useContext(AuthContext);

  async function handleRegister() {
    if (!fullName.trim() || !email.trim() || !password) {
      Alert.alert('Missing fields', 'Full name, email and password are required.');
      return;
    }
    if (password !== confirmPassword) {
      Alert.alert('Password mismatch', 'Password and confirm password must match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const reg = isTeacherRegistration
        ? await registerTeacher(fullName.trim(), email.trim(), password)
        : await registerStudent(fullName.trim(), email.trim(), password, referralCode.trim() || null);
      if (!reg.ok) {
        Alert.alert(
          'Register failed',
          String(reg?.data?.detail || `Unable to register ${registrationRole} account`)
        );
        return;
      }
      navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <SafeAreaView style={styles.authContainer}>
      <ScrollView contentContainerStyle={styles.authInner} keyboardShouldPersistTaps="handled">
        <View style={styles.authHeader}>
          <Text style={styles.authTitle}>{isTeacherRegistration ? 'Teacher Sign Up' : 'Student Sign Up'}</Text>
          <Text style={styles.authSubtitle}>Create your account to continue.</Text>
        </View>

        <TextInput style={styles.input} placeholder="Full Name" value={fullName} onChangeText={setFullName} />
        <TextInput style={styles.input} placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" />
        <TextInput style={styles.input} placeholder="Password" value={password} onChangeText={setPassword} secureTextEntry />
        <TextInput
          style={styles.input}
          placeholder="Confirm Password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
        />
        {!isTeacherRegistration ? (
          <TextInput
            style={styles.input}
            placeholder="Class referral code (optional)"
            value={referralCode}
            onChangeText={setReferralCode}
          />
        ) : null}

        <TouchableOpacity style={styles.primaryButton} onPress={handleRegister} disabled={isSubmitting}>
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>
              Create {isTeacherRegistration ? 'Teacher' : 'Student'} Account
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.navigate('Login', { selectedRole: registrationRole })}>
          <Text style={styles.secondaryButtonText}>Back to {isTeacherRegistration ? 'Teacher' : 'Student'} Login</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

function ProfileScreen({ navigation }) {
  const { user, logout } = useContext(AuthContext);
  const role = String(user?.role || '').toLowerCase();

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <View style={styles.profileCard}>
        <Text style={styles.userName}>{user?.full_name || 'Guest'}</Text>
        <Text style={styles.userEmail}>{user?.email || 'Not signed in'}</Text>
        <Text style={styles.roleBadge}>{role || 'guest'}</Text>
      </View>

      <TouchableOpacity
        style={[styles.primaryButton, { marginTop: 10 }]}
        onPress={async () => {
          await logout();
          navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
        }}
      >
        <Text style={styles.buttonText}>Logout</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function MainTabs() {
  const { user } = useContext(AuthContext);
  const role = String(user?.role || '').toLowerCase();

  if (role === 'student') {
    return (
      <Tab.Navigator
        screenOptions={{
          tabBarActiveTintColor: '#000000',
          tabBarInactiveTintColor: '#60646C',
          tabBarStyle: {
            height: 62,
            paddingBottom: 8,
            backgroundColor: '#FFFFFF',
            borderTopColor: '#E0E1E6',
            borderTopWidth: 1,
          },
          tabBarLabelStyle: { fontWeight: '600' },
          headerShown: false,
        }}
      >
        <Tab.Screen
          name="Home"
          component={StudentDashboardScreen}
          options={{ tabBarIcon: ({ color }) => <Home size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Learn"
          component={StudentLearnScreen}
          options={{ tabBarIcon: ({ color }) => <LibraryBig size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Practice"
          component={StudentPracticeScreen}
          options={{ tabBarIcon: ({ color }) => <BookOpen size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Community"
          component={FeedScreen}
          options={{ tabBarIcon: ({ color }) => <Search size={22} color={color} /> }}
        />
        <Tab.Screen
          name="VQA Tutor"
          component={VQAScreen}
          options={{ tabBarIcon: ({ color }) => <Sparkles size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Profile"
          component={StudentProfileScreen}
          options={{ tabBarIcon: ({ color }) => <User size={22} color={color} /> }}
        />
      </Tab.Navigator>
    );
  }

  if (role === 'teacher') {
    return (
      <Tab.Navigator
        screenOptions={{
          tabBarActiveTintColor: '#4F46E5',
          tabBarInactiveTintColor: '#60646C',
          tabBarStyle: {
            height: 62,
            paddingBottom: 8,
            backgroundColor: '#FFFFFF',
            borderTopColor: '#DCE1FF',
            borderTopWidth: 1,
          },
          tabBarLabelStyle: { fontWeight: '600' },
          headerShown: false,
        }}
      >
        <Tab.Screen
          name="Dashboard"
          component={TeacherDashboardScreen}
          options={{ tabBarIcon: ({ color }) => <Home size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Classrooms"
          component={ClassroomScreen}
          options={{ tabBarIcon: ({ color }) => <BookOpen size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Quizzes"
          component={TeacherQuizListScreen}
          options={{ tabBarIcon: ({ color }) => <BookOpen size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Resources"
          component={TeacherResourcesScreen}
          options={{ tabBarIcon: ({ color }) => <LibraryBig size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Profile"
          component={TeacherProfileScreen}
          options={{ tabBarIcon: ({ color }) => <User size={22} color={color} /> }}
        />
      </Tab.Navigator>
    );
  }

  if (role === 'admin') {
    return (
      <Tab.Navigator
        screenOptions={{
          tabBarActiveTintColor: '#9A3412',
          tabBarInactiveTintColor: '#9CA3AF',
          tabBarStyle: { height: 62, paddingBottom: 8 },
          headerShown: false,
        }}
      >
        <Tab.Screen
          name="Dashboard"
          component={AdminDashboardScreen}
          options={{ tabBarIcon: ({ color }) => <Home size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Users"
          component={AdminTeacherScreen}
          options={{ tabBarIcon: ({ color }) => <Users size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Classrooms"
          component={AdminClassroomManagementScreen}
          options={{ tabBarIcon: ({ color }) => <BookOpen size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Moderation"
          component={AdminModerationScreen}
          options={{ tabBarIcon: ({ color }) => <Search size={22} color={color} /> }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileScreen}
          options={{ tabBarIcon: ({ color }) => <User size={22} color={color} /> }}
        />
      </Tab.Navigator>
    );
  }

  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: '#4F46E5',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: { height: 62, paddingBottom: 8 },
        headerStyle: { backgroundColor: '#F8FAFC' },
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Tab.Screen
        name="Feed"
        component={FeedScreen}
        options={{ tabBarIcon: ({ color }) => <Search size={22} color={color} /> }}
      />

      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ tabBarIcon: ({ color }) => <User size={22} color={color} /> }}
      />
    </Tab.Navigator>
  );
}

function AppNavigator() {
  const { token, isAuthReady } = useContext(AuthContext);

  if (!isAuthReady) {
    return (
      <SafeAreaView style={styles.authContainer}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#6366F1" />
          <Text style={styles.loadingText}>Checking authentication...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <NavigationContainer>
      <StatusBar barStyle="dark-content" />
      <Stack.Navigator initialRouteName={token ? 'MainTabs' : 'RoleSelect'} screenOptions={{ headerShown: false }}>
        <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen
          name="StudentEditProfile"
          component={StudentEditProfileScreen}
          options={{
            headerShown: true,
            title: 'Edit Profile',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="StudentChangePassword"
          component={StudentChangePasswordScreen}
          options={{
            headerShown: true,
            title: 'Change Password',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="TeacherEditProfile"
          component={StudentEditProfileScreen}
          options={{
            headerShown: true,
            title: 'Edit Profile',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="TeacherChangePassword"
          component={StudentChangePasswordScreen}
          options={{
            headerShown: true,
            title: 'Change Password',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="TeacherCommunityFeed"
          component={FeedScreen}
          options={{
            headerShown: true,
            title: 'Community Feed',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="StudentMyClasses"
          component={StudentMyClassesScreen}
          options={{
            headerShown: true,
            title: 'My Classes',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="StudentHelpAbout"
          component={StudentHelpAboutScreen}
          options={{
            headerShown: true,
            title: 'Help / About',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="StudentClassrooms"
          component={ClassroomScreen}
          options={{
            headerShown: true,
            title: 'Classrooms',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="ClassroomTimeline"
          component={ClassroomTimelineScreen}
          options={({ route }) => ({
            headerShown: true,
            title: route?.params?.classroomName || 'Classroom Timeline',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          })}
        />
        <Stack.Screen
          name="StudentQuizAttempt"
          component={StudentQuizAttemptScreen}
          options={({ route }) => ({
            headerShown: true,
            title: route?.params?.title || 'Quiz Attempt',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          })}
        />
        <Stack.Screen
          name="StudentQuizReview"
          component={StudentQuizReviewScreen}
          options={({ route }) => ({
            headerShown: true,
            title: route?.params?.title || 'Quiz Review',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          })}
        />
        <Stack.Screen
          name="StudentPracticeSession"
          component={StudentPracticeSessionScreen}
          options={({ route }) => ({
            headerShown: true,
            title: route?.params?.title || route?.params?.topicName || 'Practice Session',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          })}
        />
        <Stack.Screen
          name="StudentTopicDetail"
          component={StudentTopicDetailScreen}
          options={({ route }) => ({
            headerShown: true,
            title: route?.params?.topicName || 'Topic Detail',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          })}
        />
        <Stack.Screen
          name="TeacherQuizCreate"
          component={TeacherQuizScreen}
          options={{
            headerShown: true,
            title: 'Create Quiz',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="TeacherQuizDetail"
          component={TeacherQuizDetailScreen}
          options={({ route }) => ({
            headerShown: true,
            title: route?.params?.title || 'Quiz Detail',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          })}
        />
        <Stack.Screen
          name="CreatePost"
          component={CreatePostScreen}
          options={{
            headerShown: true,
            title: 'Create Post',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="PostDetail"
          component={PostDetailScreen}
          options={{
            headerShown: true,
            title: 'Post Detail',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
        <Stack.Screen
          name="TeacherQuizResults"
          component={TeacherQuizListScreen}
          options={{
            headerShown: true,
            title: 'Quiz Management',
            headerStyle: { backgroundColor: '#FFFFFF' },
            headerTitleStyle: { color: '#1C2024', fontWeight: '700' },
            headerTintColor: '#1C2024',
          }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <AppNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  roleSelectContainer: { flex: 1, backgroundColor: '#ECEFF4' },
  roleSelectInner: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 180,
  },
  roleSelectHeader: {
    alignItems: 'center',
    marginBottom: 26,
  },
  roleSelectTitle: {
    fontSize: 48,
    fontWeight: '800',
    color: '#0B1A3A',
  },
  roleSelectSubtitle: {
    marginTop: 6,
    fontSize: 20,
    color: '#2F4A6D',
  },
  roleOptionCard: {
    backgroundColor: '#F5F7FB',
    borderWidth: 1,
    borderColor: '#D6D9E0',
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  roleOptionIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#DDE6F8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  roleOptionContent: { flex: 1 },
  roleOptionTitle: { fontSize: 24, color: '#061132', fontWeight: '700' },
  roleOptionDescription: { marginTop: 2, color: '#29466C', fontSize: 16 },
  adminLoginLink: {
    marginTop: 8,
    color: '#334155',
    textAlign: 'center',
    fontWeight: '700',
  },
  authContainer: { flex: 1, backgroundColor: '#FFFFFF' },
  authInner: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 60, paddingBottom: 40 },
  loginInner: { justifyContent: 'space-between' },
  loginTopContent: { width: '100%' },
  loginBottomWrap: { width: '100%', alignItems: 'center', marginTop: 24 },
  authHeader: { marginBottom: 24 },
  authTitle: { fontSize: 32, fontWeight: 'bold', color: '#1E293B' },
  authSubtitle: { fontSize: 14, color: '#64748B', marginTop: 8 },
  switchRoleText: { color: '#4F46E5', fontWeight: '700', textAlign: 'center', fontSize: 14 },
  authHintText: { color: '#64748B', textAlign: 'center', marginTop: 10, fontWeight: '600' },
  roleRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  roleChip: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  roleChipActive: { backgroundColor: '#E0E7FF', borderColor: '#6366F1' },
  roleChipText: { color: '#334155', fontWeight: '700' },
  roleChipTextActive: { color: '#3730A3' },
  input: {
    backgroundColor: '#F1F5F9',
    padding: 14,
    borderRadius: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  passwordInput: { flex: 1, padding: 14, fontSize: 16 },
  eyeIcon: { padding: 14 },
  primaryButton: {
    backgroundColor: '#6366F1',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryButtonText: { color: '#6366F1', textAlign: 'center', marginTop: 12, fontWeight: '700' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, color: '#475569', fontWeight: '500' },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    marginBottom: 12,
  },
  userName: { fontSize: 20, fontWeight: '700', color: '#1E293B' },
  userEmail: { marginTop: 4, color: '#64748B' },
  roleBadge: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: '#E0E7FF',
    color: '#3730A3',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    textTransform: 'capitalize',
    fontWeight: '700',
  },
  sectionTitle: { fontWeight: '700', color: '#1E293B', marginBottom: 8 },
  menuItem: { paddingVertical: 8 },
  menuText: { color: '#334155', fontWeight: '600' },
});
