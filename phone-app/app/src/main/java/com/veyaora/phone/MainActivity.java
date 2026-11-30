package com.veyaora.phone;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import com.google.firebase.FirebaseApp;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.database.DataSnapshot;
import com.google.firebase.database.DatabaseReference;
import com.google.firebase.database.FirebaseDatabase;
import com.google.firebase.database.ServerValue;

import java.text.DateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {
    private static final int REQUEST_NOTIFICATIONS = 4102;
    private final int background = Color.rgb(9, 13, 20);
    private final int panel = Color.rgb(20, 28, 39);
    private final int textColor = Color.rgb(235, 242, 247);
    private final int muted = Color.rgb(148, 163, 184);
    private FirebaseAuth auth;
    private FirebaseDatabase database;
    private String phoneUid = "";
    private String phoneName = "You";
    private TextView status;
    private TextView uidView;
    private LinearLayout messageList;
    private LinearLayout root;
    private DatabaseReference inboxRef;
    private com.google.firebase.database.ValueEventListener inboxListener;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(background);
        getWindow().setNavigationBarColor(background);
        auth = FirebaseAuth.getInstance(FirebaseApp.getInstance());
        database = FirebaseDatabase.getInstance(FirebaseApp.getInstance());
        buildUi();
        status.setText("CONNECTING TO VEYAORA...");
        if (auth.getCurrentUser() != null) {
            phoneUid = auth.getCurrentUser().getUid();
            checkPhoneSetup();
        } else {
            auth.signInAnonymously().addOnCompleteListener(task -> {
                if (!task.isSuccessful() || auth.getCurrentUser() == null) {
                    status.setText("SIGN-IN FAILED. CHECK YOUR INTERNET CONNECTION.");
                    return;
                }
                phoneUid = auth.getCurrentUser().getUid();
                uidView.setText("DEVICE ID: " + phoneUid);
                checkPhoneSetup();
            });
        }
    }

    private void buildUi() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(18), dp(18), dp(18), dp(14));
        root.setBackgroundColor(background);

        TextView title = new TextView(this);
        title.setText("VEYΛORA PHONE");
        title.setTextColor(Color.rgb(0, 210, 255));
        title.setTextSize(22);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        root.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("PRIVATE MESSAGES · /PHONE");
        subtitle.setTextColor(muted);
        subtitle.setTextSize(11);
        subtitle.setPadding(0, dp(4), 0, dp(12));
        root.addView(subtitle);

        status = new TextView(this);
        status.setTextColor(textColor);
        status.setTextSize(13);
        status.setPadding(dp(12), dp(12), dp(12), dp(12));
        status.setBackgroundColor(panel);
        root.addView(status, new LinearLayout.LayoutParams(-1, -2));

        uidView = new TextView(this);
        uidView.setTextColor(muted);
        uidView.setTextSize(10);
        uidView.setText("DEVICE ID: Connecting...");
        uidView.setPadding(0, dp(12), 0, dp(4));
        root.addView(uidView);

        Button copy = button("COPY DEVICE ID");
        copy.setOnClickListener(v -> {
            if (phoneUid.isEmpty()) return;
            ClipboardManager clipboard = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            clipboard.setPrimaryClip(ClipData.newPlainText("VEYAORA Phone device ID", phoneUid));
            Toast.makeText(this, "Device ID copied", Toast.LENGTH_SHORT).show();
        });
        root.addView(copy);

        Button check = button("CHECK SETUP / REFRESH");
        check.setOnClickListener(v -> checkPhoneSetup());
        root.addView(check);

        Button notifications = button("ENABLE MESSAGE NOTIFICATIONS");
        notifications.setOnClickListener(v -> requestNotificationAccess());
        root.addView(notifications);

        Button stopNotifications = button("DISABLE MESSAGE NOTIFICATIONS");
        stopNotifications.setOnClickListener(v -> {
            stopService(new Intent(this, PhoneNotificationService.class));
            Toast.makeText(this, "Message notifications stopped", Toast.LENGTH_SHORT).show();
        });
        root.addView(stopNotifications);

        TextView inboxTitle = new TextView(this);
        inboxTitle.setText("INBOX");
        inboxTitle.setTextColor(textColor);
        inboxTitle.setTextSize(15);
        inboxTitle.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        inboxTitle.setPadding(0, dp(18), 0, dp(8));
        root.addView(inboxTitle);

        ScrollView scroll = new ScrollView(this);
        messageList = new LinearLayout(this);
        messageList.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(messageList);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1f));
        setContentView(root);
    }

    private Button button(String label) {
        Button button = new Button(this);
        button.setText(label);
        button.setTextSize(10);
        button.setTextColor(textColor);
        button.setAllCaps(false);
        button.setBackgroundTintList(android.content.res.ColorStateList.valueOf(panel));
        button.setLayoutParams(new LinearLayout.LayoutParams(-1, dp(46)));
        return button;
    }

    private void checkPhoneSetup() {
        if (phoneUid.isEmpty() && auth.getCurrentUser() != null) phoneUid = auth.getCurrentUser().getUid();
        if (phoneUid.isEmpty()) {
            status.setText("WAITING FOR SECURE SIGN-IN...");
            return;
        }
        uidView.setText("DEVICE ID: " + phoneUid);
        database.getReference("phoneOwnerUid").get().addOnSuccessListener(snapshot -> {
            String configured = snapshot.getValue(String.class);
            if (configured == null || configured.trim().isEmpty()) {
                status.setText("ONE-TIME SETUP: In Firebase Realtime Database, add a root value named phoneOwnerUid with this device ID. Then tap CHECK SETUP / REFRESH.");
                return;
            }
            if (!phoneUid.equals(configured)) {
                status.setText("THIS INSTALL IS NOT THE REGISTERED PHONE. Check that phoneOwnerUid matches the device ID shown above.");
                return;
            }
            status.setText("CONNECTED · THIS DEVICE IS THE PRIVATE PHONE INBOX.");
            startInboxListener();
        }).addOnFailureListener(error ->
                status.setText("CAN’T READ PHONE SETUP. MAKE SURE THE PHONE DATABASE RULES HAVE BEEN DEPLOYED."));
    }

    private void requestNotificationAccess() {
        if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_NOTIFICATIONS);
            return;
        }
        startNotificationService();
    }

    private void startNotificationService() {
        if (phoneUid.isEmpty()) {
            Toast.makeText(this, "Finish phone setup first", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent intent = new Intent(this, PhoneNotificationService.class);
        intent.putExtra("ownerUid", phoneUid);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(intent);
        else startService(intent);
        Toast.makeText(this, "Message notifications enabled", Toast.LENGTH_SHORT).show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_NOTIFICATIONS && grantResults.length > 0 &&
                grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            startNotificationService();
        } else if (requestCode == REQUEST_NOTIFICATIONS) {
            Toast.makeText(this, "Allow notifications in Android Settings to receive message alerts.", Toast.LENGTH_LONG).show();
        }
    }

    private void startInboxListener() {
        DatabaseReference next = database.getReference("phoneInbox").child(phoneUid).child("messages");
        if (inboxRef != null && inboxListener != null) inboxRef.removeEventListener(inboxListener);
        inboxRef = next;
        inboxListener = new com.google.firebase.database.ValueEventListener() {
            @Override public void onDataChange(DataSnapshot snapshot) { renderMessages(snapshot); }
            @Override public void onCancelled(com.google.firebase.database.DatabaseError error) {
                status.setText("INBOX ERROR: " + error.getMessage());
            }
        };
        inboxRef.addValueEventListener(inboxListener);
    }

    private void renderMessages(DataSnapshot snapshot) {
        messageList.removeAllViews();
        if (!snapshot.exists()) {
            TextView empty = new TextView(this);
            empty.setText("No /phone messages yet.");
            empty.setTextColor(muted);
            empty.setPadding(0, dp(12), 0, dp(12));
            messageList.addView(empty);
            return;
        }
        for (DataSnapshot item : snapshot.getChildren()) {
            String senderUid = item.child("senderUid").getValue(String.class);
            String senderName = item.child("senderName").getValue(String.class);
            String message = item.child("text").getValue(String.class);
            Long createdAt = item.child("createdAt").getValue(Long.class);
            LinearLayout card = new LinearLayout(this);
            card.setOrientation(LinearLayout.VERTICAL);
            card.setPadding(dp(12), dp(10), dp(12), dp(10));
            card.setBackgroundTintList(null);
            card.setBackgroundColor(panel);
            LinearLayout.LayoutParams cardParams = new LinearLayout.LayoutParams(-1, -2);
            cardParams.bottomMargin = dp(8);
            messageList.addView(card, cardParams);

            TextView who = new TextView(this);
            who.setText((senderName == null ? "VEYAORA FRIEND" : senderName) +
                    (createdAt == null ? "" : " · " + DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(new Date(createdAt))));
            who.setTextColor(Color.rgb(0, 210, 255));
            who.setTextSize(11);
            who.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
            card.addView(who);

            TextView body = new TextView(this);
            body.setText(message == null ? "" : message);
            body.setTextColor(textColor);
            body.setTextSize(15);
            body.setPadding(0, dp(7), 0, dp(8));
            card.addView(body);

            Button reply = new Button(this);
            reply.setText("REPLY PRIVATELY");
            reply.setTextSize(10);
            reply.setAllCaps(false);
            reply.setOnClickListener(v -> showReplyDialog(senderUid, senderName));
            card.addView(reply);
        }
    }

    private void showReplyDialog(String senderUid, String senderName) {
        if (senderUid == null || senderUid.isEmpty()) return;
        EditText input = new EditText(this);
        input.setHint("Write a private reply...");
        input.setTextColor(textColor);
        input.setHintTextColor(muted);
        new AlertDialog.Builder(this)
                .setTitle("Reply to " + (senderName == null ? "friend" : senderName))
                .setView(input)
                .setNegativeButton("CANCEL", null)
                .setPositiveButton("SEND", (dialog, which) -> sendPrivateReply(senderUid, input.getText().toString().trim()))
                .show();
    }

    private void sendPrivateReply(String senderUid, String message) {
        if (message.isEmpty() || message.length() > 300) {
            Toast.makeText(this, "Reply must be between 1 and 300 characters.", Toast.LENGTH_SHORT).show();
            return;
        }
        Map<String, Object> reply = new HashMap<>();
        reply.put("ownerUid", phoneUid);
        reply.put("senderName", phoneName);
        reply.put("text", message);
        reply.put("createdAt", ServerValue.TIMESTAMP);
        database.getReference("phoneReplies").child(senderUid).push().setValue(reply)
                .addOnSuccessListener(unused -> Toast.makeText(this, "Private reply sent", Toast.LENGTH_SHORT).show())
                .addOnFailureListener(error -> Toast.makeText(this, "Reply failed: " + error.getMessage(), Toast.LENGTH_LONG).show());
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    @Override
    protected void onDestroy() {
        if (inboxRef != null && inboxListener != null) inboxRef.removeEventListener(inboxListener);
        super.onDestroy();
    }
}
