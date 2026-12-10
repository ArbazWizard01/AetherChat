import { BrandLogo } from "./BrandLogo";
import { ThemeSwitcher } from "./ThemeSwitcher";
import React, { useState } from "react";
import { Input, Button, Tabs, Typography, message } from "antd";
import { UserOutlined, LockOutlined, MailOutlined } from "@ant-design/icons";
import axios from "axios";
import { useAuth } from "../context/AuthContext.js";
import { API_BASE_URL } from "../config/api.js";

import {
  CenteredContainer,
  StyledCard,
  HeaderContainer,
  BrandTitle,
  StyledForm,
  FormFooter,
} from "./AuthView.styles.js";

const { Text } = Typography;
type AuthMode = "login" | "register";

export const AuthView: React.FC<{ initialMode?: AuthMode }> = ({ initialMode = "login" }) => {
  const { login } = useAuth();
  const [activeTab, setActiveTab] = useState<AuthMode>(initialMode);
  const [loading, setLoading] = useState(false);
  const [form] = StyledForm.useForm();

  const handleSubmit = async (values: any) => {
    setLoading(true);
    try {
      const endpoint =
        activeTab === "login" ? "/auth/login" : "/auth/register";

      const payload =
        activeTab === "login"
          ? { identifier: values.identifier, password: values.password }
          : {
              username: values.username,
              email: values.email,
              password: values.password,
            };

      const response = await axios.post(`${API_BASE_URL}${endpoint}`, payload);

      if (activeTab === "login") {
        message.success("Welcome back to AetherChat!");
        login(response.data.token, response.data.user);
      } else {
        message.success("Registration successful! Sign in to continue.");
        setActiveTab("login");
        form.resetFields();
      }
    } catch (error: any) {
      const errorMsg =
        error.response?.data?.error || "An unexpected server error occurred.";
      message.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <CenteredContainer>
      <StyledCard>
        <HeaderContainer>
          <BrandTitle level={2}><BrandLogo size={38} /></BrandTitle>
          <div style={{ marginTop: 14 }}><ThemeSwitcher /></div>
          <Text type="secondary">Secure, real-time decentralized threads</Text>
        </HeaderContainer>

        <Tabs
          activeKey={activeTab}
          onChange={(key) => {
            setActiveTab(key as AuthMode);
            form.resetFields();
          }}
          centered
          items={[
            { label: "Sign In", key: "login" },
            { label: "Create Account", key: "register" },
          ]}
        />

        <StyledForm form={form} layout="vertical" onFinish={handleSubmit}>
          {activeTab === "login" ? (
            <StyledForm.Item
              name="identifier"
              rules={[
                {
                  required: true,
                  message: "Please enter your username or email!",
                },
              ]}
            >
              <Input
                prefix={<UserOutlined />}
                placeholder="Username or Email"
                size="large"
              />
            </StyledForm.Item>
          ) : (
            <>
              <StyledForm.Item
                name="username"
                rules={[
                  { required: true, message: "Please input your username!" },
                ]}
              >
                <Input
                  prefix={<UserOutlined />}
                  placeholder="Username"
                  size="large"
                />
              </StyledForm.Item>

              <StyledForm.Item
                name="email"
                rules={[
                  { required: true, message: "Please input your email!" },
                  {
                    type: "email",
                    message: "Please enter a valid email address!",
                  },
                ]}
              >
                <Input
                  prefix={<MailOutlined />}
                  placeholder="Email address"
                  size="large"
                />
              </StyledForm.Item>
            </>
          )}

          <StyledForm.Item
            name="password"
            rules={[{ required: true, message: "Please input your password!" }]}
          >
            <Input.Password
              prefix={<LockOutlined />}
              placeholder="Password"
              size="large"
            />
          </StyledForm.Item>

          <StyledForm.Item>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
            >
              {activeTab === "login" ? "Log In" : "Register Now"}
            </Button>
          </StyledForm.Item>
        </StyledForm>

        <FormFooter>
          <Text type="secondary">
            {activeTab === "login"
              ? "New to the platform?"
              : "Already possess an identity?"}{" "}
            <a
              onClick={() =>
                setActiveTab(activeTab === "login" ? "register" : "login")
              }
            >
              {activeTab === "login" ? "Create an account" : "Sign in instead"}
            </a>
          </Text>
        </FormFooter>
      </StyledCard>
    </CenteredContainer>
  );
};
