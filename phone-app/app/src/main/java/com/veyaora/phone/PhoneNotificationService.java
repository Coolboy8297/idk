package com.veyaora.phone;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import androidx.annotation.Nullable;

import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.database.ChildEventListener;
import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseError;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;

import java.util.HashSet;
import java.util.Set;

public class PhoneNotificationService extends Service {
    private static final int SERVICE_NOTIFICATION_ID = 7301;
    private DatabaseReference messagesRef;
    private ChildEventListener listener;
    private final Set<String> knownMessages = new HashSet<>();

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createForegroundNotification();
        String ownerUid = intent == null ? null : intent.getStringExtra("ownerUid");
        FirebaseAuth auth = FirebaseAuth.getInstance(FirebaseApp.getInstance());
        if (ownerUid == null && auth.getCurrentUser() != null) ownerUid = auth.getCurrentUser().getUid();
        if (ownerUid == null || auth.getCurrentUser() == null ||
                !ownerUid.equals(auth.getCurrentUser().getUid())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (messagesRef != null) return START_STICKY;
        messagesRef = FirebaseDatabase.getInstance(FirebaseApp.getInstance())
                .getReference("phoneInbox").child(ownerUid).child("messages");
        messagesRef.get().addOnSuccessListener(snapshot -> {
            for (DataSnapshot child : snapshot.getChildren()) knownMessages.add(child.getKey());
            attachMessageListener();
        }).addOnFailureListener(error -> stopSelf());
        return START_STICKY;
    }

    private void createForegroundNotification() {
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(this, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            notification = new Notification.Builder(this, PhoneApplication.SERVICE_CHANNEL)
                    .setSmallIcon(android.R.drawable.sym_action_chat)
                    .setContentTitle("VEYΛORA Phone is connected")
                    .setContentText("Listening for private /phone messages")
                    .setContentIntent(pending)
                    .setOngoing(true)
                    .build();
        } else {
            notification = new Notification.Builder(this)
                    .setSmallIcon(android.R.drawable.sym_action_chat)
                    .setContentTitle("VEYΛORA Phone is connected")
                    .setContentText("Listening for private /phone messages")
                    .setContentIntent(pending)
                    .setOngoing(true)
                    .build();
        }
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(SERVICE_NOTIFICATION_ID, notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING);
        } else {
            startForeground(SERVICE_NOTIFICATION_ID, notification);
        }
    }

    private void attachMessageListener() {
        if (messagesRef == null || listener != null) return;
        listener = new ChildEventListener() {
            @Override public void onChildAdded(DataSnapshot snapshot, String previousChildName) {
                String id = snapshot.getKey();
                if (id == null || !knownMessages.add(id)) return;
                String sender = snapshot.child("senderName").getValue(String.class);
                String body = snapshot.child("text").getValue(String.class);
                showMessageNotification(id, sender == null ? "VEYAORA friend" : sender,
                        body == null ? "You have a new message." : body);
            }
            @Override public void onChildChanged(DataSnapshot snapshot, String previousChildName) {}
            @Override public void onChildRemoved(DataSnapshot snapshot) {}
            @Override public void onChildMoved(DataSnapshot snapshot, String previousChildName) {}
            @Override public void onCancelled(DatabaseError error) {}
        };
        messagesRef.addChildEventListener(listener);
    }

    private void showMessageNotification(String id, String sender, String body) {
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pending = PendingIntent.getActivity(this, id.hashCode(), open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification notification;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            notification = new Notification.Builder(this, PhoneApplication.MESSAGE_CHANNEL)
                    .setSmallIcon(android.R.drawable.sym_action_chat)
                    .setContentTitle("VEYΛORA · " + sender)
                    .setContentText(body)
                    .setStyle(new Notification.BigTextStyle().bigText(body))
                    .setAutoCancel(true)
                    .setContentIntent(pending)
                    .build();
        } else {
            notification = new Notification.Builder(this)
                    .setSmallIcon(android.R.drawable.sym_action_chat)
                    .setContentTitle("VEYΛORA · " + sender)
                    .setContentText(body)
                    .setAutoCancel(true)
                    .setContentIntent(pending)
                    .build();
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.notify(id.hashCode(), notification);
    }

    @Override
    public void onDestroy() {
        if (messagesRef != null && listener != null) messagesRef.removeEventListener(listener);
        super.onDestroy();
    }

    @Nullable @Override public IBinder onBind(Intent intent) { return null; }
}
