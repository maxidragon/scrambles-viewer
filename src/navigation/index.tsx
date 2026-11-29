import React from 'react';
import { Text, TouchableOpacity, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { HomeScreen } from '../screens/HomeScreen';
import { ViewerScreen } from '../screens/ViewerScreen';
import { AboutScreen } from '../screens/AboutScreen';

export type RootStackParamList = {
  Home: undefined;
  Viewer: { initialIndex: number };
  About: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function Navigation() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerStyle: { backgroundColor: '#003087' },
          headerTintColor: '#fff',
          headerTitleStyle: { fontWeight: '700' },
          headerBackTitle: 'Back',
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={({ navigation }) => ({
            title: 'Scrambles Viewer',
            headerRight: () => (
              <TouchableOpacity
                onPress={() => navigation.navigate('About')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="About Scrambles Viewer"
              >
                <Text style={styles.headerIcon}>ⓘ</Text>
              </TouchableOpacity>
            ),
          })}
        />
        <Stack.Screen
          name="Viewer"
          component={ViewerScreen}
          options={{ title: 'Scramble Sets', headerShown: true }}
        />
        <Stack.Screen
          name="About"
          component={AboutScreen}
          options={{ title: 'About' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  headerIcon: { color: '#fff', fontSize: 22 },
});
