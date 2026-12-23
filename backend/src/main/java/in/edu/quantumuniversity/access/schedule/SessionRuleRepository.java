package in.edu.quantumuniversity.access.schedule;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface SessionRuleRepository extends JpaRepository<SessionRule, UUID> {
    List<SessionRule> findByRevisionId(UUID revisionId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from SessionRule r where r.revisionId = :revisionId")
    void deleteByRevisionId(UUID revisionId);
}
