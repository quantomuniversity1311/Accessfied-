package in.edu.quantumuniversity.access.support;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.jayway.jsonpath.JsonPath;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.AbstractMockHttpServletRequestBuilder;

/** HTTP helpers: native clients send Bearer + X-QA-Client: native. */
public final class Http {
    private Http() {}

    public static <B extends AbstractMockHttpServletRequestBuilder<B>> B nativeClient(B b, String token) {
        b.header("X-QA-Client", "native");
        if (token != null) b.header("Authorization", "Bearer " + token);
        return b;
    }

    public static String loginNative(MockMvc mvc, String loginId, String password) throws Exception {
        MvcResult r = mvc.perform(nativeClient(post("/api/v1/auth/login"), null).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"loginId\":\"" + loginId + "\",\"password\":\"" + password + "\"}"))
                .andReturn();
        if (r.getResponse().getStatus() != 200) {
            throw new AssertionError("login failed: " + r.getResponse().getStatus() + " " + r.getResponse().getContentAsString());
        }
        return JsonPath.read(r.getResponse().getContentAsString(), "$.accessToken");
    }

    public static <T> T json(MvcResult r, String path) throws Exception {
        return JsonPath.read(r.getResponse().getContentAsString(), path);
    }
}
