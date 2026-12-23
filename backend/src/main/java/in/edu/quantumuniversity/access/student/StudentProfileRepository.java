package in.edu.quantumuniversity.access.student;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StudentProfileRepository extends JpaRepository<StudentProfile, UUID> {
    Optional<StudentProfile> findByStudentId(String studentId);

    boolean existsByStudentId(String studentId);
}
