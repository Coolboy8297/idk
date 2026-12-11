package com.veyaora.phone;

import android.app.Application;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.os.Build;

import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;

public class PhoneApplication extends Application {
    static final String SERVICE_CHANNEL = "veyaora_phone_service";
    static final String MESSAGE_CHANNEL = "veyaora_phone_messages";

    @Override
    public void onCreate() {
        super.onCreate();
        if (FirebaseApp.getApps(this).isEmpty()) {
            FirebaseOptions options = new FirebaseOptions.Builder()
                    .setApiKey("AIzaSyDWCVNU6ES2HY6zvxC0glQcExJmYUBN0vA")
                    .setApplicationId("1:618476510700:web:9c1a88a2a25e66c46ef4c9")
                    .setProjectId("veyaora")
                    .setDatabaseUrl("https://veyaora-default-rtdb.firebaseio.com")
                    .setGcmSenderId("618476510700")
                    .build();
            FirebaseApp.initializeApp(this, options);
        }
        createNotificationChannels();
    }

    private void createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(
                SERVICE_CHANNEL, "Phone connection", NotificationManager.IMPORTANCE_LOW));
        manager.createNotificationChannel(new NotificationChannel(
                MESSAGE_CHANNEL, "Phone messages", NotificationManager.IMPORTANCE_HIGH));
    }
}
